const express = require('express');
const multer = require('multer');
const path = require('path');
const { rateLimit } = require('express-rate-limit');
const { encodeDNAFromBuffer, decodeDNA } = require('./dna');
const { calculateSha256, verifyRecovery } = require('./integrity');
const { validateUpload } = require('./fileValidation');
const { LocalFileStorage } = require('./storage');
const { verifyAuthToken, getAuthToken } = require('../auth');
const { simulateErrors } = require('./simulation');
const { selectAdaptiveRedundancy } = require('./caar');
const {
  normalizeEvaluationRequest,
  estimateEvaluationWorkload,
  buildEvaluationTrials,
} = require('./statisticalEvaluation');
const { summarizeEvaluationTrials } = require('./evaluationStatistics');
const {
  DEFAULT_CONSTRAINTS,
  normalizeConstraintConfig,
  analyzeDNASequence,
  summarizeConstraintResults,
} = require('./constraints');

const originalStorage = new LocalFileStorage(path.resolve(__dirname, '../../storage/originals'));
const recoveredStorage = new LocalFileStorage(path.resolve(__dirname, '../../storage/recovered'));

async function writeRecoveryAndPersist({
  storage,
  storageKey,
  buffer,
  existingStorageKey,
  persist,
}) {
  if (!storageKey) throw new Error('A recovered storage key is required.');
  if (storageKey !== existingStorageKey) {
    await storage.write(storageKey, buffer);
  }
  try {
    await persist();
  } catch (error) {
    if (storageKey !== existingStorageKey) {
      try {
        await storage.remove(storageKey);
      } catch (cleanupError) {
        error.message = `${error.message}; recovery-file cleanup failed: ${cleanupError.message}`;
      }
    }
    throw error;
  }
}

function getConstraintConfig(request, chunkSize) {
  const overrides = request.body?.constraints;
  if (overrides !== undefined &&
      (!overrides || typeof overrides !== 'object' || Array.isArray(overrides))) {
    const error = new Error('Constraint configuration must be an object.');
    error.status = 400;
    throw error;
  }
  return normalizeConstraintConfig({
    ...DEFAULT_CONSTRAINTS,
    ...(overrides || {}),
    maxSequenceLength: chunkSize,
  });
}

function getAlgorithmRunRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    const error = new Error('Algorithm run configuration must be an object.');
    error.status = 400;
    throw error;
  }
  if (!Number.isSafeInteger(body.seed) || body.seed < 0 || body.seed > 2147483647) {
    const error = new Error('Seed must be an integer between 0 and 2147483647.');
    error.status = 400;
    throw error;
  }
  if (!['REED_SOLOMON', 'FOUNTAIN', 'CAAR'].includes(body.algorithm)) {
    const error = new Error('Algorithm must be REED_SOLOMON, FOUNTAIN, or CAAR.');
    error.status = 400;
    throw error;
  }

  if (body.algorithm === 'REED_SOLOMON') {
    if (!Number.isSafeInteger(body.parityLength) || body.parityLength < 1 || body.parityLength > 254) {
      const error = new Error('Reed-Solomon parity length must be between 1 and 254.');
      error.status = 400;
      throw error;
    }
    if (!['NUCLEOTIDE_SUBSTITUTIONS', 'ERASURES'].includes(body.mode)) {
      const error = new Error('Reed-Solomon mode must be NUCLEOTIDE_SUBSTITUTIONS or ERASURES.');
      error.status = 400;
      throw error;
    }
    if (typeof body.rate !== 'number' || !Number.isFinite(body.rate) || body.rate < 0 || body.rate > 1) {
      const error = new Error('Nucleotide substitution or byte-symbol erasure rate must be between 0 and 1.');
      error.status = 400;
      throw error;
    }
    return {
      algorithm: body.algorithm,
      options: {
        parityLength: body.parityLength,
        mode: body.mode,
        rate: body.rate,
        seed: body.seed,
      },
    };
  }

  if (!Number.isSafeInteger(body.symbolSize) || body.symbolSize < 1 || body.symbolSize > 4096 ||
      typeof body.overhead !== 'number' || !Number.isFinite(body.overhead) ||
      body.overhead < 0 || body.overhead > 20 ||
      typeof body.dropoutRate !== 'number' || !Number.isFinite(body.dropoutRate) ||
      body.dropoutRate < 0 || body.dropoutRate > 1) {
    const error = new Error('Fountain symbol size, overhead, or dropout rate is invalid.');
    error.status = 400;
    throw error;
  }
  const options = {
    symbolSize: body.symbolSize,
    overhead: body.overhead,
    dropoutRate: body.dropoutRate,
    seed: body.seed,
  };
  if (body.algorithm === 'CAAR') {
    Object.assign(options, {
      fixedOverhead: body.fixedOverhead ?? body.overhead,
      minimumOverhead: body.minimumOverhead ?? 0.1,
      maximumOverhead: body.maximumOverhead ?? 5,
      safetyFactor: body.safetyFactor ?? 1.5,
      caarCalibrationMode: body.caarCalibrationMode ?? 'CURRENT',
    });
    if (!['CURRENT', 'DECODER_AWARE'].includes(options.caarCalibrationMode)) {
      const error = new Error('CAAR calibration mode must be CURRENT or DECODER_AWARE.');
      error.status = 400;
      throw error;
    }
    try {
      selectAdaptiveRedundancy(options);
    } catch (error) {
      error.status = 400;
      throw error;
    }
  }
  return {
    algorithm: body.algorithm,
    options,
  };
}

function serializeAlgorithmRun(run) {
  return {
    id: run.id,
    algorithmName: run.algorithmName,
    status: run.status,
    success: run.success,
    errorCode: run.errorCode,
    errorMessage: run.errorMessage,
    reasonCode: run.reasonCode,
    reasonMessage: run.reasonMessage,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
    configuration: run.configuration,
    statistics: run.statistics,
    originalByteLength: Number(run.originalByteLength),
    recoveredByteLength: run.recoveredByteLength === null ? null : Number(run.recoveredByteLength),
    encodedByteLength: Number(run.encodedByteLength),
    encodedNucleotideCount: Number(run.statistics?.encodedNucleotideCount ?? (Number(run.encodedByteLength) * 4)),
    originalSha256: run.originalSha256,
    recoveredSha256: run.recoveredSha256,
    storageOverhead: run.storageOverhead,
    encodingTimeMs: run.encodingTimeMs,
    simulationTimeMs: run.simulationTimeMs,
    decodingTimeMs: run.decodingTimeMs,
    downloadAvailable: Boolean(run.success && run.recoveredStorageKey),
    createdAt: run.createdAt,
    performanceMetrics: run.performanceMetrics?.map((metric) => ({
      metricName: metric.metricName,
      value: metric.value,
      unit: metric.unit,
      details: metric.details,
    })) || [],
  };
}

function serializeEvaluationTrial(trial) {
  return {
    id: trial.id,
    experimentId: trial.experiment?.publicId ?? trial.experimentId,
    trialIndex: trial.trialIndex,
    method: trial.method,
    conditionKey: trial.conditionKey,
    condition: trial.condition,
    configuration: trial.configuration,
    channelSeed: trial.channelSeed,
    algorithmSeed: trial.algorithmSeed,
    attemptCount: trial.attemptCount,
    status: trial.status,
    reasonCode: trial.reasonCode,
    reasonMessage: trial.reasonMessage,
    originalSha256: trial.originalSha256,
    recoveredSha256: trial.recoveredSha256,
    datasetSha256: trial.experiment?.uploadedFile?.sha256 ?? trial.datasetSha256 ?? null,
    metrics: trial.metrics,
    details: trial.details,
    startedAt: trial.startedAt,
    completedAt: trial.completedAt,
  };
}

function serializeEvaluation(evaluation, trials = []) {
  return {
    publicId: evaluation.publicId,
    status: evaluation.status,
    configuration: evaluation.configuration,
    workload: evaluation.workload,
    plannedTrialCount: evaluation.plannedTrialCount,
    completedTrialCount: evaluation.completedTrialCount,
    failedTrialCount: evaluation.failedTrialCount,
    unsupportedCount: evaluation.unsupportedCount,
    summary: evaluation.summary,
    startedAt: evaluation.startedAt,
    completedAt: evaluation.completedAt,
    createdAt: evaluation.createdAt,
    trials: trials.map(serializeEvaluationTrial),
  };
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const isText = typeof value === 'string';
  let text = isText ? value : JSON.stringify(value);
  if (isText && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function evaluationTrialsCsv(evaluation, trials) {
  const columns = [
    'evaluationPublicId', 'datasetPublicId', 'datasetSha256', 'trialIndex', 'method',
    'conditionKey', 'channelType', 'requestedErrorRate', 'requestedErrorRatePercent',
    'masterSeed', 'channelSeed', 'algorithmSeed', 'attemptCount',
    'evaluationAlgorithmConfigurationJson',
    'evaluationConstraintConfigurationJson', 'trialConfigurationJson', 'status',
    'reasonCode', 'reasonMessage', 'originalSha256', 'recoveredSha256',
    'realizedErrorCount', 'realizedErrorRate', 'substitutionCount', 'insertionCount',
    'deletionCount', 'droppedStrandCount', 'droppedNucleotideCount', 'bitErrorRate',
    'nucleotideErrorRate', 'caarAdaptiveRecoveredSha256', 'caarAdaptiveDecodeCompletion',
    'caarFixedRecoveredSha256', 'caarFixedDecodeCompletion',
    'fountainDecoderDiagnosticsJson', 'caarAdaptiveDecoderDiagnosticsJson',
    'caarFixedDecoderDiagnosticsJson', 'metricsJson', 'detailsJson',
    'startedAt', 'completedAt',
  ];
  const algorithmConfiguration = {
    methods: evaluation.configuration.methods,
    conditions: evaluation.configuration.conditions,
    trialCount: evaluation.configuration.trialCount,
    masterSeed: evaluation.configuration.masterSeed,
    options: evaluation.configuration.options,
  };
  return [
    columns.join(','),
    ...trials.map((trial) => {
      const row = {
        evaluationPublicId: evaluation.publicId,
        datasetPublicId: trial.experiment?.publicId ?? trial.experimentId,
        datasetSha256: trial.experiment?.uploadedFile?.sha256 ?? trial.datasetSha256,
        trialIndex: trial.trialIndex,
        method: trial.method,
        conditionKey: trial.conditionKey,
        channelType: trial.condition?.channelType,
        requestedErrorRate: trial.condition?.requestedRate,
        requestedErrorRatePercent: trial.condition?.requestedRatePercent,
        masterSeed: evaluation.configuration.masterSeed,
        channelSeed: trial.channelSeed,
        algorithmSeed: trial.algorithmSeed,
        attemptCount: trial.attemptCount,
        evaluationAlgorithmConfigurationJson: JSON.stringify(algorithmConfiguration),
        evaluationConstraintConfigurationJson: JSON.stringify(evaluation.configuration.constraints),
        trialConfigurationJson: JSON.stringify(trial.configuration),
        status: trial.status,
        reasonCode: trial.reasonCode,
        reasonMessage: trial.reasonMessage,
        originalSha256: trial.originalSha256,
        recoveredSha256: trial.recoveredSha256,
        realizedErrorCount: trial.metrics?.realizedErrorCount,
        realizedErrorRate: trial.metrics?.realizedErrorRate,
        substitutionCount: trial.metrics?.substitutionCount,
        insertionCount: trial.metrics?.insertionCount,
        deletionCount: trial.metrics?.deletionCount,
        droppedStrandCount: trial.metrics?.droppedStrandCount,
        droppedNucleotideCount: trial.metrics?.droppedNucleotideCount,
        bitErrorRate: trial.metrics?.bitErrorRate,
        nucleotideErrorRate: trial.metrics?.nucleotideErrorRate,
        caarAdaptiveRecoveredSha256: trial.metrics?.caarAdaptiveRecoveredSha256,
        caarAdaptiveDecodeCompletion: trial.metrics?.caarAdaptiveDecodeCompletion,
        caarFixedRecoveredSha256: trial.metrics?.caarFixedRecoveredSha256,
        caarFixedDecodeCompletion: trial.metrics?.caarFixedDecodeCompletion,
        fountainDecoderDiagnosticsJson: JSON.stringify(
          trial.details?.fountainDecoderDiagnostics ?? null,
        ),
        caarAdaptiveDecoderDiagnosticsJson: JSON.stringify(
          trial.details?.caar?.adaptive?.decoderDiagnostics ?? null,
        ),
        caarFixedDecoderDiagnosticsJson: JSON.stringify(
          trial.details?.caar?.fixed?.decoderDiagnostics ?? null,
        ),
        metricsJson: JSON.stringify(trial.metrics),
        detailsJson: JSON.stringify(trial.details),
        startedAt: trial.startedAt,
        completedAt: trial.completedAt,
      };
      return columns.map((column) => csvCell(row[column])).join(',');
    }),
  ].join('\r\n');
}

function evaluationSummaryCsv(summaries) {
  const columns = [
    'datasetPublicId', 'method', 'conditionKey', 'channelType', 'requestedErrorRate',
    'requestedErrorRatePercent', 'plannedTrialCount', 'attemptedTrialCount',
    'failedTrialCount', 'unsupportedTrialCount', 'recoverySuccessCount',
    'recoverySuccessSampleCount', 'recoverySuccessRate', 'recoverySuccessWilson95Lower',
    'recoverySuccessWilson95Upper', 'exactReconstructionSuccessCount',
    'exactReconstructionSampleCount', 'exactReconstructionRate',
    'exactReconstructionWilson95Lower', 'exactReconstructionWilson95Upper',
    'decodeCompletionCount', 'decodeCompletionSampleCount', 'decodeCompletionRate',
    'decodeCompletionWilson95Lower', 'decodeCompletionWilson95Upper',
    'caarAdaptiveSuccessCount', 'caarAdaptiveSampleCount', 'caarAdaptiveSuccessRate',
    'caarAdaptiveWilson95Lower', 'caarAdaptiveWilson95Upper', 'caarFixedSuccessCount',
    'caarFixedSampleCount', 'caarFixedSuccessRate', 'caarFixedWilson95Lower',
    'caarFixedWilson95Upper', 'caarPairedTrialCount',
    'caarAdaptiveOnlySuccessCount', 'caarFixedOnlySuccessCount',
    'caarBothSuccessCount', 'caarBothFailedCount', 'caarPairedSuccessRateDifference',
    'caarPairedSuccessRateDifferenceCI95Lower', 'caarPairedSuccessRateDifferenceCI95Upper',
    'caarPairedSuccessRateDifferenceCI95Status', 'realizedErrorCountMean',
    'realizedErrorCountSampleCount', 'realizedErrorRateMean', 'realizedErrorRateSampleCount',
    'caarFixedRealizedErrorCountMean', 'caarFixedRealizedErrorCountSampleCount',
    'caarFixedRealizedErrorRateMean', 'caarFixedRealizedErrorRateSampleCount',
    'metricName', 'metricSampleCount', 'mean', 'standardDeviation', 'minimum',
    'maximum', 'median', 'confidenceInterval95Lower', 'confidenceInterval95Upper',
    'confidenceInterval95Status',
  ];
  const rows = [];
  for (const summary of summaries) {
    for (const [metricName, metric] of Object.entries(summary.metrics)) {
      rows.push({
        experimentId: summary.datasetPublicId,
        datasetPublicId: summary.datasetPublicId,
        method: summary.method,
        conditionKey: summary.conditionKey,
        channelType: summary.condition?.channelType,
        requestedErrorRate: summary.condition?.requestedRate,
        requestedErrorRatePercent: summary.condition?.requestedRatePercent,
        plannedTrialCount: summary.plannedTrialCount,
        attemptedTrialCount: summary.attemptedTrialCount,
        failedTrialCount: summary.failedTrialCount,
        unsupportedTrialCount: summary.unsupportedTrialCount,
        recoverySuccessCount: summary.successfulRecoveryCount,
        recoverySuccessSampleCount: summary.binaryMetricSampleCounts.recoverySuccess,
        recoverySuccessRate: summary.recoverySuccessRate,
        recoverySuccessWilson95Lower: summary.recoverySuccessWilson95?.lower,
        recoverySuccessWilson95Upper: summary.recoverySuccessWilson95?.upper,
        exactReconstructionSuccessCount: summary.exactReconstructionCount,
        exactReconstructionSampleCount: summary.binaryMetricSampleCounts.exactFileReconstruction,
        exactReconstructionRate: summary.exactReconstructionRate,
        exactReconstructionWilson95Lower: summary.exactReconstructionWilson95?.lower,
        exactReconstructionWilson95Upper: summary.exactReconstructionWilson95?.upper,
        decodeCompletionCount: summary.decodeCompletedCount,
        decodeCompletionSampleCount: summary.binaryMetricSampleCounts.decodeCompletion,
        decodeCompletionRate: summary.decodeCompletionRate,
        decodeCompletionWilson95Lower: summary.decodeCompletionWilson95?.lower,
        decodeCompletionWilson95Upper: summary.decodeCompletionWilson95?.upper,
        caarAdaptiveSuccessCount: summary.caarAdaptiveSuccessCount,
        caarAdaptiveSampleCount: summary.binaryMetricSampleCounts.caarAdaptiveRecoverySuccess,
        caarAdaptiveSuccessRate: summary.caarAdaptiveRecoveryRate,
        caarAdaptiveWilson95Lower: summary.caarAdaptiveRecoveryWilson95?.lower,
        caarAdaptiveWilson95Upper: summary.caarAdaptiveRecoveryWilson95?.upper,
        caarFixedSuccessCount: summary.caarFixedSuccessCount,
        caarFixedSampleCount: summary.binaryMetricSampleCounts.caarFixedRecoverySuccess,
        caarFixedSuccessRate: summary.caarFixedRecoveryRate,
        caarFixedWilson95Lower: summary.caarFixedRecoveryWilson95?.lower,
        caarFixedWilson95Upper: summary.caarFixedRecoveryWilson95?.upper,
        caarPairedTrialCount: summary.caarPairedTrialCount,
        caarAdaptiveOnlySuccessCount: summary.caarAdaptiveOnlySuccessCount,
        caarFixedOnlySuccessCount: summary.caarFixedOnlySuccessCount,
        caarBothSuccessCount: summary.caarBothSuccessCount,
        caarBothFailedCount: summary.caarBothFailedCount,
        caarPairedSuccessRateDifference: summary.caarPairedSuccessRateDifference,
        caarPairedSuccessRateDifferenceCI95Lower:
          summary.caarPairedSuccessRateDifferenceConfidenceInterval95?.lower,
        caarPairedSuccessRateDifferenceCI95Upper:
          summary.caarPairedSuccessRateDifferenceConfidenceInterval95?.upper,
        caarPairedSuccessRateDifferenceCI95Status:
          summary.caarPairedSuccessRateDifferenceIntervalStatus,
        realizedErrorCountMean: summary.metrics.realizedErrorCount.mean,
        realizedErrorCountSampleCount: summary.metrics.realizedErrorCount.sampleCount,
        realizedErrorRateMean: summary.metrics.realizedErrorRate.mean,
        realizedErrorRateSampleCount: summary.metrics.realizedErrorRate.sampleCount,
        caarFixedRealizedErrorCountMean: summary.metrics.caarFixedRealizedErrorCount.mean,
        caarFixedRealizedErrorCountSampleCount: summary.metrics.caarFixedRealizedErrorCount.sampleCount,
        caarFixedRealizedErrorRateMean: summary.metrics.caarFixedRealizedErrorRate.mean,
        caarFixedRealizedErrorRateSampleCount: summary.metrics.caarFixedRealizedErrorRate.sampleCount,
        metricName,
        metricSampleCount: metric.sampleCount,
        mean: metric.mean,
        standardDeviation: metric.standardDeviation,
        minimum: metric.minimum,
        maximum: metric.maximum,
        median: metric.median,
        confidenceInterval95Lower: metric.confidenceInterval95?.lower,
        confidenceInterval95Upper: metric.confidenceInterval95?.upper,
        confidenceInterval95Status: metric.confidenceInterval95Status ??
          (metric.confidenceInterval95 ? 'ESTIMATED' : 'UNAVAILABLE'),
      });
    }
  }
  return [
    columns.join(','),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(',')),
  ].join('\r\n');
}

function createResearchRouter(prisma) {
  const router = express.Router();
  const uploadRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => `user:${req.researchUserId}`,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Research upload limit reached. Try again later.' },
  });
  const simulationRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    keyGenerator: (req) => `user:${req.researchUserId}`,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Simulation limit reached. Try again later.' },
  });
  const algorithmRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => `user:${req.researchUserId}`,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Algorithm run limit reached. Try again later.' },
  });
  const evaluationRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    keyGenerator: (req) => `user:${req.researchUserId}`,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Statistical evaluation limit reached. Try again later.' },
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  });

  function getUserId(req) {
    const token = getAuthToken(req);
    if (!token) return null;
    try {
      return verifyAuthToken(token).sub;
    } catch {
      return null;
    }
  }

  function requireResearchAuth(req, res, next) {
    const userId = getUserId(req);
    if (!process.env.JWT_SECRET) return res.status(500).json({ error: 'JWT_SECRET is not configured.' });
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    req.researchUserId = Number(userId);
    next();
  }

  async function findOwnedExperiment(req, res) {
    const publicId = req.params.publicId;
    const experiment = await prisma.researchExperiment.findFirst({
      where: { publicId, ownerId: req.researchUserId },
      include: {
        uploadedFile: true,
        encodingJob: { include: { chunks: { orderBy: { chunkIndex: 'asc' } } } },
        recoveryResult: true,
      },
    });
    if (!experiment) {
      res.status(404).json({ error: 'Research experiment not found.' });
      return null;
    }
    return experiment;
  }

  async function findOwnedEvaluation(ownerId, publicId) {
    return prisma.researchEvaluation.findFirst({
      where: { ownerId, publicId },
      include: {
        trials: {
          orderBy: [{ experimentId: 'asc' }, { conditionKey: 'asc' }, { method: 'asc' }, { trialIndex: 'asc' }],
          include: {
            experiment: {
              select: {
                publicId: true,
                uploadedFile: { select: { sizeBytes: true, sha256: true } },
              },
            },
          },
        },
      },
    });
  }

  function summarizeEvaluation(evaluation) {
    return summarizeEvaluationTrials(evaluation.trials.map((trial) => ({
      ...trial,
      datasetPublicId: trial.experiment.publicId,
      datasetSizeBytes: trial.experiment.uploadedFile
        ? Number(trial.experiment.uploadedFile.sizeBytes)
        : null,
    })));
  }

  router.use(requireResearchAuth);

  router.get('/dashboard', async (req, res, next) => {
    try {
      const ownerId = req.researchUserId;
      const [experiments, experimentCount, algorithmRuns, pendingAlgorithmRuns, totalErrorSimulations] = await Promise.all([
        prisma.researchExperiment.findMany({
          where: { ownerId },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            uploadedFile: true,
            encodingJob: true,
            recoveryResult: true,
            _count: { select: { errorSimulations: true, algorithmRuns: true } },
          },
        }),
        prisma.researchExperiment.count({ where: { ownerId } }),
        prisma.algorithmRun.findMany({
          where: {
            experiment: { is: { ownerId } },
            status: { in: ['COMPLETED', 'FAILED'] },
          },
          select: {
            algorithmName: true,
            success: true,
            storageOverhead: true,
            encodingTimeMs: true,
            simulationTimeMs: true,
            decodingTimeMs: true,
            performanceMetrics: {
              select: { metricName: true, value: true },
            },
          },
        }),
        prisma.algorithmRun.count({
          where: {
            experiment: { is: { ownerId } },
            status: { in: ['PENDING', 'RUNNING'] },
          },
        }),
        prisma.errorSimulation.count({
          where: { experiment: { is: { ownerId } } },
        }),
      ]);

      const groups = new Map();
      for (const run of algorithmRuns) {
        const values = groups.get(run.algorithmName) || [];
        values.push(run);
        groups.set(run.algorithmName, values);
      }
      const average = (runs, selector) => {
        const values = runs.map(selector).filter(Number.isFinite);
        return values.length === 0 ? null : values.reduce((total, value) => total + value, 0) / values.length;
      };
      const summary = [...groups.entries()].map(([algorithmName, runs]) => {
        const successCount = runs.filter((run) => run.success).length;
        const metricAverage = (metricName) => average(runs, (run) =>
          run.performanceMetrics.find((metric) => metric.metricName === metricName)?.value);
        return {
          algorithmName,
          runCount: runs.length,
          successCount,
          failureCount: runs.length - successCount,
          observedRecoverySuccessRate: successCount / runs.length,
          averageStorageOverhead: metricAverage('STORAGE_OVERHEAD'),
          averageEncodingTimeMs: average(runs, (run) => run.encodingTimeMs),
          averageSimulationTimeMs: average(runs, (run) => run.simulationTimeMs),
          averageDecodingTimeMs: average(runs, (run) => run.decodingTimeMs),
          averageBitErrorRate: metricAverage('BIT_ERROR_RATE'),
          averageNucleotideErrorRate: metricAverage('NUCLEOTIDE_ERROR_RATE'),
        };
      });
      const successfulRuns = algorithmRuns.filter((run) => run.status === 'COMPLETED' && run.success).length;
      const failedRuns = algorithmRuns.filter((run) => run.status === 'FAILED').length;

      res.json({
        summary: {
          experimentCount,
          totalErrorSimulations,
          totalAlgorithmRuns: algorithmRuns.length + pendingAlgorithmRuns,
          pendingAlgorithmRuns,
          successfulAlgorithmRuns: successfulRuns,
          failedAlgorithmRuns: failedRuns,
          observedRecoverySuccessRate: algorithmRuns.length === 0
            ? null
            : successfulRuns / algorithmRuns.length,
          algorithms: summary,
        },
        recentExperiments: experiments.map((experiment) => ({
          publicId: experiment.publicId,
          name: experiment.name,
          status: experiment.status,
          createdAt: experiment.createdAt,
          originalFile: experiment.uploadedFile ? {
            name: experiment.uploadedFile.originalName,
            sizeBytes: Number(experiment.uploadedFile.sizeBytes),
            sha256: experiment.uploadedFile.sha256,
          } : null,
          encodingStatus: experiment.encodingJob?.status || null,
          sequenceCount: experiment.encodingJob?.sequenceCount || 0,
          recoverySuccess: experiment.recoveryResult?.success ?? null,
          errorSimulationCount: experiment._count.errorSimulations,
          algorithmRunCount: experiment._count.algorithmRuns,
        })),
        measurementNote: 'Recovery rate aggregates observed single runs for this account; it is descriptive, not a multi-trial guarantee.',
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments', async (req, res, next) => {
    try {
      const experiments = await prisma.researchExperiment.findMany({
        where: { ownerId: req.researchUserId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          uploadedFile: true,
          encodingJob: true,
          recoveryResult: true,
        },
      });
      res.json({
        experiments: experiments.map((experiment) => ({
          publicId: experiment.publicId,
          name: experiment.name,
          status: experiment.status,
          createdAt: experiment.createdAt,
          originalFile: experiment.uploadedFile ? {
            name: experiment.uploadedFile.originalName,
            sizeBytes: Number(experiment.uploadedFile.sizeBytes),
            sha256: experiment.uploadedFile.sha256,
          } : null,
          encodingStatus: experiment.encodingJob?.status || null,
          sequenceCount: experiment.encodingJob?.sequenceCount || 0,
          recoverySuccess: experiment.recoveryResult?.success ?? null,
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/experiments', uploadRateLimit, upload.single('file'), async (req, res, next) => {
    let storageKey = null;
    try {
      const validation = validateUpload(req.file);
      const originalBuffer = req.file.buffer;
      const sha256 = calculateSha256(originalBuffer);
      const extension = validation.extension.replace('.', '');
      storageKey = originalStorage.createKey(extension);

      await originalStorage.write(storageKey, originalBuffer);

      const experiment = await prisma.researchExperiment.create({
        data: {
          name: path.basename(req.file.originalname, validation.extension),
          ownerId: req.researchUserId,
          status: 'PENDING',
          algorithmName: 'BASIC_DNA',
          uploadedFile: {
            create: {
              ownerId: req.researchUserId,
              originalName: req.file.originalname,
              mimeType: req.file.mimetype,
              detectedMimeType: validation.detectedMimeType,
              sizeBytes: originalBuffer.length,
              sha256,
              storageKey,
              uploadStatus: 'UPLOADED',
            },
          },
          encodingJob: {
            create: {
              status: 'PENDING',
              mappingJson: {
                '00': 'A',
                '01': 'C',
                '10': 'G',
                '11': 'T',
              },
              chunkSize: 4096,
              originalByteLength: originalBuffer.length,
              originalBitLength: originalBuffer.length * 8,
              paddingLength: 0,
              sequenceCount: 0,
            },
          },
        },
        include: {
          uploadedFile: true,
          encodingJob: true,
        },
      });

      res.status(201).json({
        experiment: {
          publicId: experiment.publicId,
          name: experiment.name,
          status: experiment.status,
          originalFile: {
            name: experiment.uploadedFile.originalName,
            sizeBytes: Number(experiment.uploadedFile.sizeBytes),
            sha256: experiment.uploadedFile.sha256,
            mimeType: experiment.uploadedFile.mimeType,
          },
          encoding: {
            status: experiment.encodingJob.status,
          },
        },
      });
    } catch (error) {
      if (storageKey) await originalStorage.remove(storageKey).catch(() => {});
      next(error);
    }
  });

  router.post('/experiments/:publicId/encode', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      if (!experiment.uploadedFile || !experiment.encodingJob) {
        return res.status(409).json({ error: 'Experiment has no upload or encoding job.' });
      }
      if (experiment.encodingJob.status === 'COMPLETED') {
        return res.status(200).json({ experiment: await publicExperiment(prisma, experiment.publicId, req.researchUserId) });
      }
      const constraintConfig = getConstraintConfig(req, experiment.encodingJob.chunkSize);

      await prisma.encodingJob.update({
        where: { id: experiment.encodingJob.id },
        data: { status: 'RUNNING', startedAt: new Date(), errorCode: null, errorMessage: null },
      });
      await prisma.researchExperiment.update({
        where: { id: experiment.id },
        data: { status: 'RUNNING', startedAt: new Date(), errorCode: null, errorMessage: null },
      });

      const originalBuffer = await originalStorage.read(experiment.uploadedFile.storageKey);
      const sha256 = calculateSha256(originalBuffer);
      if (sha256 !== experiment.uploadedFile.sha256) {
        throw new Error('Stored original file SHA-256 does not match upload metadata.');
      }

      const encoded = encodeDNAFromBuffer(originalBuffer, { chunkSize: experiment.encodingJob.chunkSize });
      const validationResults = encoded.chunks.map((chunk) => analyzeDNASequence(
        chunk.sequence,
        {
          chunkIndex: chunk.chunkIndex,
          nucleotideOffset: chunk.nucleotideOffset,
          nucleotideLength: chunk.nucleotideLength,
          originalByteOffset: chunk.originalByteOffset,
          originalByteLength: chunk.originalByteLength,
        },
        constraintConfig,
      ));
      const constraintReport = summarizeConstraintResults(validationResults, constraintConfig);
      const constraintsRejected = constraintConfig.policy === 'REJECT' &&
        constraintReport.invalidSequenceCount > 0;

      await prisma.$transaction([
        prisma.dNAChunk.deleteMany({ where: { encodingJobId: experiment.encodingJob.id } }),
        prisma.dNAChunk.createMany({
          data: encoded.chunks.map((chunk) => ({
            encodingJobId: experiment.encodingJob.id,
            chunkIndex: chunk.chunkIndex,
            sequenceId: chunk.sequenceId,
            sequence: chunk.sequence,
            nucleotideOffset: chunk.nucleotideOffset,
            nucleotideLength: chunk.nucleotideLength,
            originalByteOffset: chunk.originalByteOffset,
            originalByteLength: chunk.originalByteLength,
            paddingLength: chunk.paddingLength,
            gcPercent: validationResults[chunk.chunkIndex].gcPercent,
            homopolymerMax: validationResults[chunk.chunkIndex].homopolymerMax,
            isValid: validationResults[chunk.chunkIndex].isValid,
            validationJson: validationResults[chunk.chunkIndex],
          })),
        }),
        prisma.encodingJob.update({
          where: { id: experiment.encodingJob.id },
          data: {
            status: constraintsRejected ? 'FAILED' : 'COMPLETED',
            paddingLength: encoded.paddingLength,
            sequenceCount: encoded.chunks.length,
            encodingTimeMs: Math.max(0, Math.round(encoded.encodingTimeMs)),
            constraintConfig,
            constraintReport,
            errorCode: constraintsRejected ? 'BIOLOGICAL_CONSTRAINTS_REJECTED' : null,
            errorMessage: constraintsRejected
              ? `${constraintReport.invalidSequenceCount} DNA sequence chunk(s) failed biological constraints.`
              : null,
            completedAt: new Date(),
          },
        }),
        prisma.researchExperiment.update({
          where: { id: experiment.id },
          data: {
            status: constraintsRejected ? 'FAILED' : 'RUNNING',
            errorCode: constraintsRejected ? 'BIOLOGICAL_CONSTRAINTS_REJECTED' : null,
            errorMessage: constraintsRejected
              ? `${constraintReport.invalidSequenceCount} DNA sequence chunk(s) failed biological constraints.`
              : null,
            completedAt: constraintsRejected ? new Date() : null,
          },
        }),
      ]);

      if (constraintsRejected) {
        return res.status(422).json({
          error: 'DNA encoding was rejected because one or more sequences violate the configured biological constraints.',
          experiment: await publicExperiment(prisma, experiment.publicId, req.researchUserId),
        });
      }

      res.json({ experiment: await publicExperiment(prisma, experiment.publicId, req.researchUserId) });
    } catch (error) {
      if (error.status === 400) return next(error);
      await markEncodingFailed(prisma, req, res, error).catch(() => {});
      next(error);
    }
  });

  router.post('/experiments/:publicId/decode', async (req, res, next) => {
    let experiment = null;
    try {
      experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      if (!experiment.uploadedFile || !experiment.encodingJob) {
        return res.status(409).json({ error: 'Experiment has no upload or encoding job.' });
      }
      if (experiment.encodingJob.status !== 'COMPLETED') {
        return res.status(409).json({
          error: experiment.encodingJob.errorMessage || 'DNA encoding must complete before decoding.',
          experiment: serializeExperiment(experiment),
        });
      }

      const originalBuffer = await originalStorage.read(experiment.uploadedFile.storageKey);
      const decoded = decodeDNA(
        experiment.encodingJob.chunks.map((chunk) => ({
          chunkIndex: chunk.chunkIndex,
          sequence: chunk.sequence,
          nucleotideOffset: chunk.nucleotideOffset,
          nucleotideLength: chunk.nucleotideLength,
          originalByteOffset: Number(chunk.originalByteOffset),
          originalByteLength: chunk.originalByteLength,
        })),
        {
          paddingLength: experiment.encodingJob.paddingLength,
          originalBitLength: Number(experiment.encodingJob.originalBitLength),
          originalByteLength: Number(experiment.encodingJob.originalByteLength),
          chunkSize: experiment.encodingJob.chunkSize,
          expectedChunkCount: experiment.encodingJob.sequenceCount,
          totalNucleotideLength: experiment.encodingJob.chunks.reduce(
            (total, chunk) => total + chunk.nucleotideLength,
            0,
          ),
        },
      );
      const verification = verifyRecovery(originalBuffer, decoded.buffer);
      let recoveryKey = null;

      if (verification.success) {
        recoveryKey = recoveredStorage.createKey(path.extname(experiment.uploadedFile.originalName).replace('.', '') || 'bin');
      }

      const existingRecoveryKey = experiment.recoveryResult?.recoveredStorageKey || null;
      const persistRecovery = async () => prisma.$transaction(async (tx) => {
        await tx.recoveryResult.upsert({
          where: { experimentId: experiment.id },
          update: {
            success: verification.success,
            reasonCode: verification.success ? 'HASH_VERIFIED' : 'HASH_MISMATCH',
            reasonMessage: verification.success
              ? 'Recovered file size and SHA-256 match the original.'
              : 'Recovered file size or SHA-256 differs from the original.',
            originalSizeBytes: verification.originalSize,
            recoveredSizeBytes: verification.recoveredSize,
            originalSha256: verification.originalSha256,
            recoveredSha256: verification.recoveredSha256,
            recoveredStorageKey: recoveryKey,
            decodingTimeMs: Math.max(0, Math.round(decoded.decodingTimeMs)),
          },
          create: {
            experimentId: experiment.id,
            success: verification.success,
            reasonCode: verification.success ? 'HASH_VERIFIED' : 'HASH_MISMATCH',
            reasonMessage: verification.success
              ? 'Recovered file size and SHA-256 match the original.'
              : 'Recovered file size or SHA-256 differs from the original.',
            originalSizeBytes: verification.originalSize,
            recoveredSizeBytes: verification.recoveredSize,
            originalSha256: verification.originalSha256,
            recoveredSha256: verification.recoveredSha256,
            recoveredStorageKey: recoveryKey,
            decodingTimeMs: Math.max(0, Math.round(decoded.decodingTimeMs)),
          },
        });
        await tx.researchExperiment.update({
          where: { id: experiment.id },
          data: {
            status: verification.success ? 'COMPLETED' : 'FAILED',
            completedAt: new Date(),
            errorCode: verification.success ? null : 'HASH_MISMATCH',
            errorMessage: verification.success ? null : 'Recovered file integrity verification failed.',
          },
        });
      });

      if (verification.success) {
        await writeRecoveryAndPersist({
          storage: recoveredStorage,
          storageKey: recoveryKey,
          buffer: decoded.buffer,
          existingStorageKey: existingRecoveryKey,
          persist: persistRecovery,
        });
      } else {
        await persistRecovery();
      }

      res.json({ experiment: await publicExperiment(prisma, experiment.publicId, req.researchUserId) });
    } catch (error) {
      if (experiment?.uploadedFile) {
        try {
          await prisma.$transaction(async (tx) => {
            await tx.recoveryResult.upsert({
              where: { experimentId: experiment.id },
              update: {
                success: false,
                reasonCode: 'DECODING_FAILED',
                reasonMessage: error.message,
                originalSizeBytes: experiment.uploadedFile.sizeBytes,
                recoveredSizeBytes: null,
                originalSha256: experiment.uploadedFile.sha256,
                recoveredSha256: null,
                recoveredStorageKey: null,
                decodingTimeMs: null,
              },
              create: {
                experimentId: experiment.id,
                success: false,
                reasonCode: 'DECODING_FAILED',
                reasonMessage: error.message,
                originalSizeBytes: experiment.uploadedFile.sizeBytes,
                originalSha256: experiment.uploadedFile.sha256,
                recoveredSizeBytes: null,
                recoveredSha256: null,
                recoveredStorageKey: null,
                decodingTimeMs: null,
              },
            });
            await tx.researchExperiment.update({
              where: { id: experiment.id },
              data: {
                status: 'FAILED',
                errorCode: 'DECODING_FAILED',
                errorMessage: error.message,
                completedAt: new Date(),
              },
            });
          });
        } catch (persistenceError) {
          console.error(persistenceError);
        }
      }
      next(error);
    }
  });

  router.post('/experiments/:publicId/simulations', simulationRateLimit, async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      if (experiment.encodingJob?.status !== 'COMPLETED') {
        return res.status(409).json({ error: 'DNA encoding must complete before error simulation.' });
      }

      const startedAt = process.hrtime.bigint();
      const result = simulateErrors(
        experiment.encodingJob.chunks.map((chunk) => ({
          chunkIndex: chunk.chunkIndex,
          sequence: chunk.sequence,
        })),
        req.body,
      );
      const executionTimeMs = Number((process.hrtime.bigint() - startedAt) / 1000000n);
      const { rates } = result.config;

      const simulation = await prisma.$transaction(async (tx) => {
        const created = await tx.errorSimulation.create({
          data: {
            experimentId: experiment.id,
            seed: result.config.seed,
            errorTypes: result.config.errorTypes,
            substitutionRate: rates.SUBSTITUTION,
            insertionRate: rates.INSERTION,
            deletionRate: rates.DELETION,
            dropoutRate: rates.DROPOUT,
            ...result.statistics,
            executionTimeMs,
          },
        });
        await tx.errorSimulationChunk.createMany({
          data: result.chunks.map((chunk, index) => ({
            simulationId: created.id,
            dnaChunkId: experiment.encodingJob.chunks[index].id,
            corruptedSequence: chunk.corruptedSequence,
            isDropped: chunk.isDropped,
            inputNucleotideCount: chunk.inputNucleotideCount,
            outputNucleotideCount: chunk.outputNucleotideCount,
            substitutionCount: chunk.substitutionCount,
            insertionCount: chunk.insertionCount,
            deletionCount: chunk.deletionCount,
          })),
        });
        return created;
      });

      res.status(201).json({
        simulation: {
          id: simulation.id,
          seed: simulation.seed,
          errorTypes: simulation.errorTypes,
          rates: {
            substitution: simulation.substitutionRate,
            insertion: simulation.insertionRate,
            deletion: simulation.deletionRate,
            dropout: simulation.dropoutRate,
          },
          statistics: result.statistics,
          executionTimeMs,
          previewChunks: result.chunks.slice(0, 3).map((chunk) => ({
            chunkIndex: chunk.chunkIndex,
            originalSequence: chunk.originalSequence,
            corruptedSequence: chunk.corruptedSequence,
            isDropped: chunk.isDropped,
            substitutionCount: chunk.substitutionCount,
            insertionCount: chunk.insertionCount,
            deletionCount: chunk.deletionCount,
          })),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/experiments/:publicId/algorithm-runs', algorithmRateLimit, async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      if (!experiment.uploadedFile) {
        return res.status(409).json({ error: 'Experiment has no uploaded file.' });
      }

      const request = getAlgorithmRunRequest(req.body);
      const run = await prisma.algorithmRun.create({
        data: {
          experimentId: experiment.id,
          algorithmName: request.algorithm,
          status: 'PENDING',
          configuration: request,
          statistics: {},
          reasonCode: 'QUEUED',
          reasonMessage: 'Queued for research worker processing.',
          originalByteLength: experiment.uploadedFile.sizeBytes,
          encodedByteLength: 0,
          originalSha256: experiment.uploadedFile.sha256,
          storageOverhead: 0,
          encodingTimeMs: 0,
          simulationTimeMs: 0,
          decodingTimeMs: 0,
        },
      });
      res.status(202).json({ algorithmRun: serializeAlgorithmRun(run) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments/:publicId/algorithm-runs/:runId', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      const runId = Number(req.params.runId);
      if (!Number.isSafeInteger(runId) || runId < 1) {
        return res.status(400).json({ error: 'Algorithm run identifier must be a positive integer.' });
      }
      const run = await prisma.algorithmRun.findFirst({
        where: { id: runId, experimentId: experiment.id },
        include: { performanceMetrics: true },
      });
      if (!run) return res.status(404).json({ error: 'Algorithm run not found.' });
      res.json({ algorithmRun: serializeAlgorithmRun(run) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments/:publicId/algorithm-runs', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      const runs = await prisma.algorithmRun.findMany({
        where: { experimentId: experiment.id },
        orderBy: { createdAt: 'desc' },
        include: { performanceMetrics: true },
      });
      res.json({ algorithmRuns: runs.map(serializeAlgorithmRun) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments/:publicId/metrics', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      const [runs, pendingRunCount] = await Promise.all([
        prisma.algorithmRun.findMany({
          where: { experimentId: experiment.id, status: { in: ['COMPLETED', 'FAILED'] } },
          include: { performanceMetrics: true },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.algorithmRun.count({
          where: { experimentId: experiment.id, status: { in: ['PENDING', 'RUNNING'] } },
        }),
      ]);
      const groups = new Map();
      for (const run of runs) {
        const group = groups.get(run.algorithmName) || [];
        group.push(run);
        groups.set(run.algorithmName, group);
      }

      const algorithms = [...groups.entries()].map(([algorithmName, algorithmRuns]) => {
        const successCount = algorithmRuns.filter((run) => run.success).length;
        const average = (selector) => {
          const values = algorithmRuns.map(selector).filter(Number.isFinite);
          return values.length === 0
            ? null
            : values.reduce((total, value) => total + value, 0) / values.length;
        };
        const getMetricAverage = (metricName) => average((run) =>
          run.performanceMetrics.find((metric) => metric.metricName === metricName)?.value);
        return {
          algorithmName,
          runCount: algorithmRuns.length,
          successCount,
          failureCount: algorithmRuns.length - successCount,
          observedRecoverySuccessRate: successCount / algorithmRuns.length,
          averageStorageOverhead: getMetricAverage('STORAGE_OVERHEAD'),
          averageEncodingTimeMs: getMetricAverage('ENCODING_TIME'),
          averageSimulationTimeMs: getMetricAverage('CHANNEL_SIMULATION_TIME'),
          averageDecodingTimeMs: getMetricAverage('DECODING_TIME'),
          averageBitErrorRate: getMetricAverage('BIT_ERROR_RATE'),
          averageNucleotideErrorRate: getMetricAverage('NUCLEOTIDE_ERROR_RATE'),
        };
      });

      res.json({
        experimentId: experiment.publicId,
        totalAlgorithmRuns: runs.length + pendingRunCount,
        pendingRuns: pendingRunCount,
        successfulRuns: runs.filter((run) => run.success).length,
        failedRuns: runs.filter((run) => run.status === 'FAILED').length,
        algorithms,
        measurementNote: 'These are aggregates of persisted single-run measurements, not multi-trial scientific conclusions.',
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/evaluations/estimate', evaluationRateLimit, async (req, res, next) => {
    try {
      const configuration = normalizeEvaluationRequest(req.body);
      const ownedExperiments = await prisma.researchExperiment.findMany({
        where: {
          ownerId: req.researchUserId,
          publicId: { in: configuration.experimentPublicIds },
        },
        include: { uploadedFile: true },
      });
      if (ownedExperiments.length !== configuration.experimentPublicIds.length) {
        return res.status(404).json({ error: 'One or more selected research datasets were not found.' });
      }
      if (ownedExperiments.some((experiment) => !experiment.uploadedFile)) {
        return res.status(409).json({ error: 'Every selected experiment must have an uploaded dataset.' });
      }
      const datasets = configuration.experimentPublicIds.map((publicId) =>
        ownedExperiments.find((experiment) => experiment.publicId === publicId));
      const workload = estimateEvaluationWorkload(configuration, datasets);
      res.json({ configuration, workload });
    } catch (error) {
      next(error);
    }
  });

  router.post('/evaluations', evaluationRateLimit, async (req, res, next) => {
    try {
      const configuration = normalizeEvaluationRequest(req.body);
      const ownedExperiments = await prisma.researchExperiment.findMany({
        where: {
          ownerId: req.researchUserId,
          publicId: { in: configuration.experimentPublicIds },
        },
        include: { uploadedFile: true },
      });
      if (ownedExperiments.length !== configuration.experimentPublicIds.length) {
        return res.status(404).json({ error: 'One or more selected research datasets were not found.' });
      }
      if (ownedExperiments.some((experiment) => !experiment.uploadedFile)) {
        return res.status(409).json({ error: 'Every selected experiment must have an uploaded dataset.' });
      }
      const datasets = configuration.experimentPublicIds.map((publicId) =>
        ownedExperiments.find((experiment) => experiment.publicId === publicId));
      const { workload, trials } = buildEvaluationTrials(configuration, datasets);
      const unsupportedCount = trials.filter((trial) => trial.status === 'UNSUPPORTED').length;
      const allUnsupported = unsupportedCount === trials.length;
      const summary = summarizeEvaluationTrials(trials.map((trial) => ({
        ...trial,
        metrics: null,
      })));
      const evaluation = await prisma.researchEvaluation.create({
        data: {
          ownerId: req.researchUserId,
          status: allUnsupported ? 'COMPLETED' : 'PENDING',
          configuration,
          workload,
          plannedTrialCount: workload.plannedTrialCount,
          unsupportedCount,
          summary,
          startedAt: allUnsupported ? new Date() : null,
          completedAt: allUnsupported ? new Date() : null,
          trials: {
            createMany: {
              data: trials.map((trial) => ({
                experimentId: trial.experimentId,
                trialIndex: trial.trialIndex,
                method: trial.method,
                conditionKey: trial.conditionKey,
                condition: trial.condition,
                configuration: trial.configuration,
                channelSeed: trial.channelSeed,
                algorithmSeed: trial.algorithmSeed,
                status: trial.status,
                reasonCode: trial.reasonCode,
                reasonMessage: trial.reasonMessage,
              })),
            },
          },
        },
      });
      res.status(202).json({ evaluation: serializeEvaluation(evaluation) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/evaluations', async (req, res, next) => {
    try {
      const evaluations = await prisma.researchEvaluation.findMany({
        where: { ownerId: req.researchUserId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });
      res.json({ evaluations: evaluations.map((evaluation) => serializeEvaluation(evaluation)) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/evaluations/:publicId', async (req, res, next) => {
    try {
      const evaluation = await findOwnedEvaluation(req.researchUserId, req.params.publicId);
      if (!evaluation) return res.status(404).json({ error: 'Research evaluation not found.' });
      const summary = summarizeEvaluation(evaluation);
      res.json({
        evaluation: {
          ...serializeEvaluation(evaluation, evaluation.trials),
          summary,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/evaluations/:publicId/export', async (req, res, next) => {
    try {
      const format = req.query.format ?? 'json';
      const scope = req.query.scope ?? 'trials';
      if (!['csv', 'json'].includes(format) || !['trials', 'summary'].includes(scope)) {
        return res.status(400).json({ error: 'Export format must be csv or json and scope must be trials or summary.' });
      }
      const evaluation = await findOwnedEvaluation(req.researchUserId, req.params.publicId);
      if (!evaluation) return res.status(404).json({ error: 'Research evaluation not found.' });
      const summary = summarizeEvaluation(evaluation);
      if (format === 'csv') {
        const content = scope === 'trials'
          ? evaluationTrialsCsv(evaluation, evaluation.trials)
          : evaluationSummaryCsv(summary);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="dna-store-evaluation-${evaluation.publicId}-${scope}.csv"`,
        );
        return res.send(content);
      }
      res.setHeader('Content-Disposition', `attachment; filename="dna-store-evaluation-${evaluation.publicId}-${scope}.json"`);
      res.json({
        evaluation: serializeEvaluation(evaluation, scope === 'trials' ? evaluation.trials : []),
        summary,
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments/:publicId/algorithm-runs/:runId/download', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      const runId = Number(req.params.runId);
      if (!Number.isSafeInteger(runId) || runId < 1) {
        return res.status(400).json({ error: 'Algorithm run identifier must be a positive integer.' });
      }
      const run = await prisma.algorithmRun.findFirst({
        where: {
          id: runId,
          experimentId: experiment.id,
          success: true,
        },
      });
      if (!run?.recoveredStorageKey) {
        return res.status(404).json({ error: 'Verified algorithm recovery is not available.' });
      }
      const buffer = await recoveredStorage.read(run.recoveredStorageKey);
      const safeName = path.basename(experiment.uploadedFile.originalName)
        .replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', experiment.uploadedFile.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="recovered-${safeName}"`);
      res.send(buffer);
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments/:publicId/simulations/:simulationId/chunks/:chunkIndex', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      const simulationId = Number(req.params.simulationId);
      const chunkIndex = Number(req.params.chunkIndex);
      if (!Number.isSafeInteger(simulationId) || simulationId < 1 ||
          !Number.isSafeInteger(chunkIndex) || chunkIndex < 0) {
        return res.status(400).json({ error: 'Simulation and chunk identifiers must be valid integers.' });
      }

      const chunk = await prisma.errorSimulationChunk.findFirst({
        where: {
          simulationId,
          simulation: { is: { experimentId: experiment.id } },
          dnaChunk: { is: { chunkIndex } },
        },
        include: { dnaChunk: true },
      });
      if (!chunk) return res.status(404).json({ error: 'Simulation chunk not found.' });

      res.json({
        chunk: {
          chunkIndex: chunk.dnaChunk.chunkIndex,
          originalSequence: chunk.dnaChunk.sequence,
          corruptedSequence: chunk.corruptedSequence,
          isDropped: chunk.isDropped,
          substitutionCount: chunk.substitutionCount,
          insertionCount: chunk.insertionCount,
          deletionCount: chunk.deletionCount,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments/:publicId', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      res.json({ experiment: serializeExperiment(experiment) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments/:publicId/download', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      if (!experiment.recoveryResult?.success || !experiment.recoveryResult.recoveredStorageKey) {
        return res.status(409).json({ error: 'A verified recovered file is not available.' });
      }
      const buffer = await recoveredStorage.read(experiment.recoveryResult.recoveredStorageKey);
      const safeName = path.basename(experiment.uploadedFile.originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', experiment.uploadedFile.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="recovered-${safeName}"`);
      res.send(buffer);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function serializeExperiment(experiment) {
  return {
    publicId: experiment.publicId,
    name: experiment.name,
    status: experiment.status,
    algorithmName: experiment.algorithmName,
    originalFile: experiment.uploadedFile ? {
      name: experiment.uploadedFile.originalName,
      sizeBytes: Number(experiment.uploadedFile.sizeBytes),
      sha256: experiment.uploadedFile.sha256,
      mimeType: experiment.uploadedFile.mimeType,
    } : null,
    encoding: experiment.encodingJob ? {
      status: experiment.encodingJob.status,
      chunkSize: experiment.encodingJob.chunkSize,
      paddingLength: experiment.encodingJob.paddingLength,
      sequenceCount: experiment.encodingJob.sequenceCount,
      originalByteLength: Number(experiment.encodingJob.originalByteLength),
      originalBitLength: Number(experiment.encodingJob.originalBitLength),
      encodingTimeMs: experiment.encodingJob.encodingTimeMs,
      chunks: experiment.encodingJob.chunks.map((chunk) => ({
        chunkIndex: chunk.chunkIndex,
        sequenceId: chunk.sequenceId,
        sequence: chunk.sequence,
        nucleotideLength: chunk.nucleotideLength,
        nucleotideOffset: chunk.nucleotideOffset,
        originalByteOffset: Number(chunk.originalByteOffset),
        originalByteLength: chunk.originalByteLength,
        paddingLength: chunk.paddingLength,
        gcPercent: chunk.gcPercent,
        homopolymerMax: chunk.homopolymerMax,
        isValid: chunk.isValid,
        validation: chunk.validationJson,
      })),
      constraintConfig: experiment.encodingJob.constraintConfig,
      constraintReport: experiment.encodingJob.constraintReport,
    } : null,
    recovery: experiment.recoveryResult ? {
      success: experiment.recoveryResult.success,
      reasonCode: experiment.recoveryResult.reasonCode,
      reasonMessage: experiment.recoveryResult.reasonMessage,
      originalSizeBytes: Number(experiment.recoveryResult.originalSizeBytes),
      recoveredSizeBytes: experiment.recoveryResult.recoveredSizeBytes === null
        ? null
        : Number(experiment.recoveryResult.recoveredSizeBytes),
      originalSha256: experiment.recoveryResult.originalSha256,
      recoveredSha256: experiment.recoveryResult.recoveredSha256,
      decodingTimeMs: experiment.recoveryResult.decodingTimeMs,
    } : null,
  };
}

async function publicExperiment(prisma, publicId, ownerId) {
  const experiment = await prisma.researchExperiment.findFirst({
    where: { publicId, ownerId },
    include: {
      uploadedFile: true,
      encodingJob: { include: { chunks: { orderBy: { chunkIndex: 'asc' } } } },
      recoveryResult: true,
    },
  });
  return serializeExperiment(experiment);
}

async function markEncodingFailed(prisma, req, res, error) {
  const publicId = req.params.publicId;
  const experiment = await prisma.researchExperiment.findFirst({ where: { publicId, ownerId: req.researchUserId }, include: { encodingJob: true } });
  if (!experiment) return;
  await prisma.$transaction([
    prisma.encodingJob.update({
      where: { id: experiment.encodingJob.id },
      data: { status: 'FAILED', errorCode: 'ENCODING_FAILED', errorMessage: error.message },
    }),
    prisma.researchExperiment.update({
      where: { id: experiment.id },
      data: { status: 'FAILED', errorCode: 'ENCODING_FAILED', errorMessage: error.message, completedAt: new Date() },
    }),
  ]);
}

module.exports = { createResearchRouter, serializeExperiment, writeRecoveryAndPersist };
