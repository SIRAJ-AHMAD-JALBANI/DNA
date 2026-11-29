const path = require('path');
const {
  runReedSolomonExperiment,
  runFountainExperiment,
  runCaarComparison,
} = require('./correction');
const { calculateSha256 } = require('./integrity');
const { LocalFileStorage } = require('./storage');
const { buildPerformanceMetrics } = require('./performanceMetrics');
const { runAlgorithmTrial } = require('./statisticalEvaluation');
const { summarizeEvaluationTrials } = require('./evaluationStatistics');

const originalStorage = new LocalFileStorage(path.resolve(__dirname, '../../storage/originals'));
const recoveredStorage = new LocalFileStorage(path.resolve(__dirname, '../../storage/recovered'));
const DEFAULT_STALE_EVALUATION_TRIAL_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_MAX_EVALUATION_TRIAL_ATTEMPTS = 3;

function positiveIntegerSetting(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return parsed;
}

function getEvaluationWorkerConfig(overrides = {}) {
  return {
    staleTimeoutMs: positiveIntegerSetting(
      overrides.staleTimeoutMs ?? process.env.EVALUATION_TRIAL_STALE_TIMEOUT_MS,
      DEFAULT_STALE_EVALUATION_TRIAL_TIMEOUT_MS,
      'EVALUATION_TRIAL_STALE_TIMEOUT_MS',
    ),
    maxAttempts: positiveIntegerSetting(
      overrides.maxAttempts ?? process.env.EVALUATION_TRIAL_MAX_ATTEMPTS,
      DEFAULT_MAX_EVALUATION_TRIAL_ATTEMPTS,
      'EVALUATION_TRIAL_MAX_ATTEMPTS',
    ),
  };
}

function executeAlgorithm(configuration, buffer) {
  if (configuration.algorithm === 'REED_SOLOMON') {
    return runReedSolomonExperiment(buffer, configuration.options);
  }
  if (configuration.algorithm === 'FOUNTAIN') {
    return runFountainExperiment(buffer, configuration.options);
  }
  if (configuration.algorithm === 'CAAR') {
    return runCaarComparison(buffer, configuration.options);
  }
  throw new Error('Queued algorithm configuration is not supported.');
}

async function processAlgorithmRun(prisma, runId) {
  const run = await prisma.algorithmRun.findUnique({
    where: { id: runId },
    include: { experiment: { include: { uploadedFile: true } } },
  });
  if (!run) throw new Error(`Algorithm run ${runId} does not exist.`);
  if (run.status !== 'RUNNING') throw new Error(`Algorithm run ${runId} has not been claimed.`);

  let recoveredStorageKey = null;
  try {
    const uploadedFile = run.experiment.uploadedFile;
    if (!uploadedFile) throw new Error('Research experiment has no uploaded file.');
    const originalBuffer = await originalStorage.read(uploadedFile.storageKey);
    const originalSha256 = calculateSha256(originalBuffer);
    if (originalSha256 !== uploadedFile.sha256 || originalSha256 !== run.originalSha256) {
      throw new Error('Stored original file SHA-256 does not match experiment metadata.');
    }

    const result = executeAlgorithm(run.configuration, originalBuffer);
    const performanceMetrics = buildPerformanceMetrics(result);
    if (result.success) {
      recoveredStorageKey = recoveredStorage.createKey(
        path.extname(uploadedFile.originalName).replace('.', '') || 'bin',
      );
      await recoveredStorage.write(recoveredStorageKey, result.recoveredBuffer);
    }

    await prisma.$transaction(async (tx) => {
      const updateData = {
        algorithmName: result.algorithmName,
        status: result.success ? 'COMPLETED' : 'FAILED',
        configuration: result.configuration,
        statistics: result.statistics,
        success: result.success,
        reasonCode: result.reasonCode,
        reasonMessage: result.reasonMessage,
        recoveredByteLength: result.verification?.recoveredSize ?? null,
        encodedByteLength: result.encodedByteLength,
        recoveredSha256: result.verification?.recoveredSha256 ?? null,
        storageOverhead: result.storageOverhead,
        encodingTimeMs: result.encodingTimeMs,
        simulationTimeMs: result.simulationTimeMs,
        decodingTimeMs: result.decodingTimeMs,
        recoveredStorageKey,
        errorCode: result.success ? null : result.reasonCode,
        errorMessage: result.success ? null : result.reasonMessage,
        completedAt: new Date(),
      };
      if (result.attempts.length > 0) {
        updateData.correctionAttempts = {
          createMany: {
            data: result.attempts.map((attempt) => ({
              codewordIndex: attempt.codewordIndex,
              success: attempt.success,
              correctedSymbols: attempt.correctedSymbols,
              erasureCount: attempt.erasureCount,
              errorMessage: attempt.errorMessage ?? null,
            })),
          },
        };
      }
      if (performanceMetrics.length > 0) {
        updateData.performanceMetrics = {
          createMany: {
            data: performanceMetrics.map((metric) => ({
              experimentId: run.experimentId,
              ...metric,
            })),
          },
        };
      }
      await tx.algorithmRun.update({
        where: { id: run.id },
        data: updateData,
      });
    });
    return true;
  } catch (error) {
    if (recoveredStorageKey) {
      try {
        await recoveredStorage.remove(recoveredStorageKey);
      } catch (cleanupError) {
        error.message = `${error.message}; recovery-file cleanup failed: ${cleanupError.message}`;
      }
    }
    await prisma.algorithmRun.update({
      where: { id: run.id },
      data: {
        status: 'FAILED',
        success: false,
        reasonCode: 'WORKER_FAILED',
        reasonMessage: error.message,
        errorCode: 'WORKER_FAILED',
        errorMessage: error.message,
        recoveredStorageKey: null,
        completedAt: new Date(),
      },
    });
    throw error;
  }
}

async function processNextAlgorithmRun(prisma) {
  const pending = await prisma.algorithmRun.findFirst({
    where: { status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!pending) return false;

  const claimed = await prisma.algorithmRun.updateMany({
    where: { id: pending.id, status: 'PENDING' },
    data: {
      status: 'RUNNING',
      startedAt: new Date(),
      errorCode: null,
      errorMessage: null,
    },
  });
  if (claimed.count !== 1) return false;
  await processAlgorithmRun(prisma, pending.id);
  return true;
}

async function updateEvaluationProgress(tx, evaluationId, trialStatus) {
  const countUpdate = {};
  if (trialStatus === 'COMPLETED') countUpdate.completedTrialCount = { increment: 1 };
  if (trialStatus === 'FAILED') countUpdate.failedTrialCount = { increment: 1 };
  if (trialStatus === 'UNSUPPORTED') countUpdate.unsupportedCount = { increment: 1 };
  await tx.researchEvaluation.update({
    where: { id: evaluationId },
    data: countUpdate,
  });
  const pendingCount = await tx.evaluationTrial.count({
    where: { evaluationId, status: { in: ['PENDING', 'RUNNING'] } },
  });
  if (pendingCount > 0) return;

  const trials = await tx.evaluationTrial.findMany({
    where: { evaluationId },
    include: {
      experiment: {
        select: {
          publicId: true,
          uploadedFile: { select: { sizeBytes: true } },
        },
      },
    },
  });
  const summaries = summarizeEvaluationTrials(trials.map((trial) => ({
    ...trial,
    datasetPublicId: trial.experiment.publicId,
    datasetSizeBytes: trial.experiment.uploadedFile
      ? Number(trial.experiment.uploadedFile.sizeBytes)
      : null,
  })));
  await tx.researchEvaluation.update({
    where: { id: evaluationId },
    data: { status: 'COMPLETED', summary: summaries, completedAt: new Date() },
  });
}

async function processEvaluationTrial(prisma, trialId, expectedAttemptCount) {
  const trial = await prisma.evaluationTrial.findUnique({
    where: { id: trialId },
    include: {
      evaluation: true,
      experiment: { include: { uploadedFile: true } },
    },
  });
  if (!trial) throw new Error(`Evaluation trial ${trialId} does not exist.`);
  if (trial.status !== 'RUNNING' || trial.attemptCount !== expectedAttemptCount) return false;

  let outcome;
  try {
    const uploadedFile = trial.experiment.uploadedFile;
    if (!uploadedFile) throw new Error('Evaluation dataset has no uploaded file.');
    const originalBuffer = await originalStorage.read(uploadedFile.storageKey);
    const originalSha256 = calculateSha256(originalBuffer);
    if (originalSha256 !== uploadedFile.sha256) {
      throw new Error('Stored evaluation dataset SHA-256 does not match upload metadata.');
    }

    outcome = runAlgorithmTrial({
      originalBuffer,
      trial: {
        method: trial.method,
        status: trial.status,
        condition: trial.condition,
        channelSeed: trial.channelSeed,
        algorithmSeed: trial.algorithmSeed,
      },
      options: trial.evaluation.configuration.options,
      constraints: trial.evaluation.configuration.constraints,
    });
    outcome.originalSha256 = originalSha256;
  } catch (error) {
    outcome = {
      status: 'FAILED',
      reasonCode: 'WORKER_FAILED',
      reasonMessage: error.message,
      originalSha256: null,
      recoveredSha256: null,
      metrics: null,
      details: null,
    };
  }

  return prisma.$transaction(async (tx) => {
    const persisted = await tx.evaluationTrial.updateMany({
      where: {
        id: trial.id,
        status: 'RUNNING',
        attemptCount: expectedAttemptCount,
      },
      data: {
        status: outcome.status,
        reasonCode: outcome.reasonCode,
        reasonMessage: outcome.reasonMessage,
        originalSha256: outcome.originalSha256,
        recoveredSha256: outcome.recoveredSha256,
        metrics: outcome.metrics,
        details: outcome.details,
        completedAt: new Date(),
      },
    });
    if (persisted.count !== 1) return false;
    await updateEvaluationProgress(tx, trial.evaluationId, outcome.status);
    return true;
  });
}

async function recoverStaleEvaluationTrials(prisma, options = {}) {
  const { staleTimeoutMs, maxAttempts } = getEvaluationWorkerConfig(options);
  const staleBefore = new Date(Date.now() - staleTimeoutMs);
  const staleTrials = await prisma.evaluationTrial.findMany({
    where: {
      status: 'RUNNING',
      startedAt: { lte: staleBefore },
      evaluation: { status: { in: ['PENDING', 'RUNNING'] } },
    },
    orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      evaluationId: true,
      attemptCount: true,
      startedAt: true,
    },
  });
  let requeuedCount = 0;
  let failedCount = 0;

  for (const trial of staleTrials) {
    const exhausted = trial.attemptCount >= maxAttempts;
    const recovered = await prisma.$transaction(async (tx) => {
      const update = await tx.evaluationTrial.updateMany({
        where: {
          id: trial.id,
          status: 'RUNNING',
          attemptCount: trial.attemptCount,
          startedAt: trial.startedAt,
        },
        data: exhausted
          ? {
            status: 'FAILED',
            reasonCode: 'RETRY_LIMIT_EXCEEDED',
            reasonMessage: `Worker attempt exceeded the stale timeout; maximum attempts (${maxAttempts}) reached.`,
            completedAt: new Date(),
          }
          : {
            status: 'PENDING',
            reasonCode: 'STALE_ATTEMPT_REQUEUED',
            reasonMessage: 'Worker attempt exceeded the stale timeout and was queued for retry.',
            startedAt: null,
            completedAt: null,
          },
      });
      if (update.count !== 1) return false;
      if (exhausted) {
        await updateEvaluationProgress(tx, trial.evaluationId, 'FAILED');
      }
      return true;
    });
    if (!recovered) continue;
    if (exhausted) failedCount += 1;
    else requeuedCount += 1;
  }
  return { requeuedCount, failedCount };
}

async function claimNextEvaluationTrial(prisma, options = {}) {
  const { maxAttempts } = getEvaluationWorkerConfig(options);
  const pending = await prisma.evaluationTrial.findFirst({
    where: {
      status: 'PENDING',
      attemptCount: { lt: maxAttempts },
      evaluation: { status: { in: ['PENDING', 'RUNNING'] } },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, evaluationId: true, attemptCount: true },
  });
  if (!pending) return null;

  const claimed = await prisma.evaluationTrial.updateMany({
    where: {
      id: pending.id,
      status: 'PENDING',
      attemptCount: pending.attemptCount,
      evaluation: { status: { in: ['PENDING', 'RUNNING'] } },
    },
    data: {
      status: 'RUNNING',
      attemptCount: { increment: 1 },
      startedAt: new Date(),
      reasonCode: null,
      reasonMessage: null,
    },
  });
  if (claimed.count !== 1) return null;
  await prisma.researchEvaluation.updateMany({
    where: { id: pending.evaluationId, status: 'PENDING' },
    data: { status: 'RUNNING', startedAt: new Date() },
  });
  return {
    id: pending.id,
    evaluationId: pending.evaluationId,
    attemptCount: pending.attemptCount + 1,
  };
}

async function processNextEvaluationTrial(prisma, options = {}) {
  const config = getEvaluationWorkerConfig(options);
  await recoverStaleEvaluationTrials(prisma, config);
  const claimed = await claimNextEvaluationTrial(prisma, config);
  if (!claimed) return false;
  await processEvaluationTrial(prisma, claimed.id, claimed.attemptCount);
  return true;
}

module.exports = {
  processAlgorithmRun,
  processNextAlgorithmRun,
  processEvaluationTrial,
  processNextEvaluationTrial,
  recoverStaleEvaluationTrials,
  claimNextEvaluationTrial,
  getEvaluationWorkerConfig,
  DEFAULT_STALE_EVALUATION_TRIAL_TIMEOUT_MS,
  DEFAULT_MAX_EVALUATION_TRIAL_ATTEMPTS,
  updateEvaluationProgress,
};
