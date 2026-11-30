const test = require('node:test');
const assert = require('node:assert/strict');
const supertest = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const testSchema = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).searchParams.get('schema')
  : null;
if (!testSchema?.startsWith('dna_test_')) {
  throw new Error('API tests must run through npm test to use an isolated database schema.');
}
const { app, prisma } = require('../src/index');
const { LocalFileStorage } = require('../src/research/storage');
const { writeRecoveryAndPersist } = require('../src/research/router');
const {
  processNextAlgorithmRun,
  processNextEvaluationTrial,
} = require('../src/research/algorithmRunner');

function parseCsv(csv) {
  const rows = csv.split('\r\n').map((line) => {
    const values = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"') {
        if (quoted && line[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (character === ',' && !quoted) {
        values.push(value);
        value = '';
      } else {
        value += character;
      }
    }
    values.push(value);
    return values;
  });
  const [headers, ...dataRows] = rows;
  return dataRows.map((values) => Object.fromEntries(
    headers.map((header, index) => [header, values[index]]),
  ));
}

async function waitForAlgorithmRun(publicId, runId, cookie) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const response = await supertest(app)
      .get(`/api/research/experiments/${publicId}/algorithm-runs/${runId}`)
      .set('Cookie', cookie);
    if (response.body.algorithmRun?.status !== 'PENDING' &&
        response.body.algorithmRun?.status !== 'RUNNING') {
      return response;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Worker did not complete algorithm run ${runId} within 10 seconds.`);
}

test('unauthenticated research upload is rejected', async () => {
  const response = await supertest(app)
    .post('/api/research/experiments')
    .attach('file', Buffer.from('DNA test'), 'test.txt');
  assert.equal(response.status, 401);
});

test('health and public article APIs remain reachable', async () => {
  const health = await supertest(app).get('/api/health');
  assert.equal(health.status, 200);

  const articles = await supertest(app).get('/api/articles');
  assert.equal(articles.status, 200);
});

test('recovered storage cleans a newly written file when persistence fails', async () => {
  const storage = new LocalFileStorage(path.resolve(__dirname, '../storage/recovered'));
  const key = `cleanup-${Date.now()}.txt`;
  await assert.rejects(() =>
    writeRecoveryAndPersist({
      storage,
      storageKey: key,
      buffer: Buffer.from('temporary recovered file'),
      existingStorageKey: null,
      persist: async () => {
        throw new Error('simulated database transaction failure');
      },
    }),
  /simulated database transaction failure/);
  await assert.rejects(() => storage.read(key), /ENOENT/);
});

test('recovered storage cleanup preserves an existing valid recovery', async () => {
  const storage = new LocalFileStorage(path.resolve(__dirname, '../storage/recovered'));
  const key = `existing-${Date.now()}.txt`;
  await storage.write(key, Buffer.from('existing valid recovery'));
  try {
    await assert.rejects(() =>
      writeRecoveryAndPersist({
        storage,
        storageKey: key,
        buffer: Buffer.from('replacement should not be written'),
        existingStorageKey: key,
        persist: async () => {
          throw new Error('simulated database transaction failure');
        },
      }),
    /simulated database transaction failure/);
    const existing = await storage.read(key);
    assert.equal(existing.toString(), 'existing valid recovery');
  } finally {
    await storage.remove(key);
  }
});

test('recovered storage reports cleanup failure without hiding persistence failure', async () => {
  await assert.rejects(
    () => writeRecoveryAndPersist({
      storage: {
        write: async () => {},
        remove: async () => { throw new Error('simulated file cleanup failure'); },
      },
      storageKey: 'temporary.txt',
      buffer: Buffer.from('temporary recovery'),
      existingStorageKey: null,
      persist: async () => { throw new Error('simulated database transaction failure'); },
    }),
    /simulated database transaction failure; recovery-file cleanup failed: simulated file cleanup failure/,
  );
});

test('owner can upload, encode, decode, verify and download a TXT file', async () => {
  const email = `milestone3-${Date.now()}@example.test`;
  const password = 'TestPassword123!';
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: {
      name: 'Milestone 3 Test',
      email,
      passwordHash,
      role: 'READER',
      status: 'APPROVED',
    },
  });
  const login = await supertest(app)
    .post('/api/auth/login')
    .send({ email, password });
  assert.equal(login.status, 200);
  const cookie = login.headers['set-cookie'][0].split(';')[0];
  let experimentId = null;
  let simulationId = null;
  let originalKey = null;
  let recoveredKey = null;
  let outsider = null;

  try {
    const content = Buffer.from('Milestone 3 exact DNA recovery test.\n');
    const unsupported = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', Buffer.from('unsupported'), { filename: 'test.exe', contentType: 'application/octet-stream' });
    assert.equal(unsupported.status, 400);

    const oversized = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1), { filename: 'large.txt', contentType: 'text/plain' });
    assert.equal(oversized.status, 413);

    const exactBoundary = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', Buffer.alloc(10 * 1024 * 1024, 65), { filename: 'boundary.txt', contentType: 'text/plain' });
    assert.equal(exactBoundary.status, 201);
    const exactExperiment = await prisma.researchExperiment.findUnique({
      where: { publicId: exactBoundary.body.experiment.publicId },
      include: { uploadedFile: true },
    });
    if (exactExperiment) {
      await prisma.researchExperiment.delete({ where: { id: exactExperiment.id } });
      await new LocalFileStorage(path.resolve(__dirname, '../storage/originals'))
        .remove(exactExperiment.uploadedFile.storageKey);
    }

    const upload = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', content, { filename: 'recovery.txt', contentType: 'text/plain' });
    assert.equal(upload.status, 201);
    experimentId = upload.body.experiment.publicId;

    const encode = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/encode`)
      .set('Cookie', cookie);
    assert.equal(encode.status, 200);
    assert.equal(encode.body.experiment.encoding.status, 'COMPLETED');

    const persistedExperiment = await prisma.researchExperiment.findUnique({
      where: { publicId: experimentId },
      include: { encodingJob: { include: { chunks: { orderBy: { chunkIndex: 'asc' } } } } },
    });
    const originalChunks = persistedExperiment.encodingJob.chunks;
    const originalSequenceSnapshot = originalChunks.map(({ id, sequence }) => ({ id, sequence }));
    const simulationConfig = {
      errorTypes: ['SUBSTITUTION', 'INSERTION', 'DELETION', 'DROPOUT'],
      substitutionRate: 0.08,
      insertionRate: 0.08,
      deletionRate: 0.08,
      dropoutRate: 0.08,
      seed: 4791,
    };
    const simulation = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/simulations`)
      .set('Cookie', cookie)
      .send(simulationConfig);
    assert.equal(simulation.status, 201);
    simulationId = simulation.body.simulation.id;
    assert.equal(simulation.body.simulation.seed, simulationConfig.seed);
    assert.equal(simulation.body.simulation.statistics.chunkCount, originalChunks.length);
    assert.equal(simulation.body.simulation.previewChunks[0].originalSequence, originalChunks[0].sequence);

    const persistedSimulation = await prisma.errorSimulation.findUnique({
      where: { id: simulationId },
      include: { chunks: true },
    });
    assert.equal(persistedSimulation.chunks.length, originalChunks.length);
    assert.equal(persistedSimulation.chunks[0].dnaChunkId, originalChunks[0].id);

    const repeatedSimulation = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/simulations`)
      .set('Cookie', cookie)
      .send(simulationConfig);
    assert.equal(repeatedSimulation.status, 201);
    assert.deepEqual(
      repeatedSimulation.body.simulation.previewChunks,
      simulation.body.simulation.previewChunks,
    );

    const comparison = await supertest(app)
      .get(`/api/research/experiments/${experimentId}/simulations/${simulationId}/chunks/0`)
      .set('Cookie', cookie);
    assert.equal(comparison.status, 200);
    assert.equal(comparison.body.chunk.originalSequence, originalChunks[0].sequence);
    assert.equal(
      comparison.body.chunk.corruptedSequence,
      persistedSimulation.chunks.find((chunk) => chunk.dnaChunkId === originalChunks[0].id).corruptedSequence,
    );
    const unchangedChunks = await prisma.dNAChunk.findMany({
      where: { id: { in: originalChunks.map((chunk) => chunk.id) } },
      orderBy: { chunkIndex: 'asc' },
      select: { id: true, sequence: true },
    });
    assert.deepEqual(unchangedChunks, originalSequenceSnapshot);

    const decode = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/decode`)
      .set('Cookie', cookie);
    assert.equal(decode.status, 200);
    assert.equal(decode.body.experiment.recovery.success, true);

    const details = await supertest(app)
      .get(`/api/research/experiments/${experimentId}`)
      .set('Cookie', cookie);
    assert.equal(details.status, 200);
    assert.equal(details.body.experiment.status, 'COMPLETED');

    const outsiderPasswordHash = await bcrypt.hash('OutsiderPassword123!', 12);
    outsider = await prisma.user.create({
      data: {
        name: 'Outsider Test',
        email: `outsider-${Date.now()}@example.test`,
        passwordHash: outsiderPasswordHash,
        role: 'READER',
        status: 'APPROVED',
      },
    });
    const outsiderToken = jwt.sign({ sub: outsider.id, role: outsider.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const unauthorized = await supertest(app)
      .get(`/api/research/experiments/${experimentId}`)
      .set('Cookie', `dna_token=${outsiderToken}`);
    assert.equal(unauthorized.status, 404);
    const unauthorizedDownload = await supertest(app)
      .get(`/api/research/experiments/${experimentId}/download`)
      .set('Cookie', `dna_token=${outsiderToken}`);
    assert.equal(unauthorizedDownload.status, 404);
    const unauthorizedSimulation = await supertest(app)
      .get(`/api/research/experiments/${experimentId}/simulations/${simulationId}/chunks/0`)
      .set('Cookie', `dna_token=${outsiderToken}`);
    assert.equal(unauthorizedSimulation.status, 404);

    const download = await supertest(app)
      .get(`/api/research/experiments/${experimentId}/download`)
      .set('Cookie', cookie);
    assert.equal(download.status, 200);
    assert.equal(
      download.text === content.toString() || Buffer.isBuffer(download.body),
      true,
    );

    const experiment = await prisma.researchExperiment.findUnique({
      where: { publicId: experimentId },
      include: { uploadedFile: true, recoveryResult: true },
    });
    originalKey = experiment.uploadedFile.storageKey;
    recoveredKey = experiment.recoveryResult.recoveredStorageKey;
  } finally {
    if (experimentId) {
      const experiment = await prisma.researchExperiment.findUnique({ where: { publicId: experimentId } });
      if (experiment) await prisma.researchExperiment.delete({ where: { id: experiment.id } });
    }
    const originalStorage = new LocalFileStorage(path.resolve(__dirname, '../storage/originals'));
    const recoveredStorage = new LocalFileStorage(path.resolve(__dirname, '../storage/recovered'));
    if (originalKey) await originalStorage.remove(originalKey);
    if (recoveredKey) await recoveredStorage.remove(recoveredKey);
    if (outsider) await prisma.user.delete({ where: { id: outsider.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test('owner can run, persist and download verified correction results', async () => {
  const email = `algorithms-${Date.now()}@example.test`;
  const password = 'AlgorithmTest123!';
  const user = await prisma.user.create({
    data: {
      name: 'Algorithm Test',
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: 'READER',
      status: 'APPROVED',
    },
  });
  let publicId = null;
  let outsider = null;
  let originalStorageKey = null;
  let recoveredKeys = [];
  let worker = null;

  try {
    const login = await supertest(app).post('/api/auth/login').send({ email, password });
    assert.equal(login.status, 200);
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const content = Buffer.from('Independent algorithm recovery acceptance fixture.');
    const upload = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', content, { filename: 'algorithms.txt', contentType: 'text/plain' });
    assert.equal(upload.status, 201);
    publicId = upload.body.experiment.publicId;
    const uploadedExperiment = await prisma.researchExperiment.findUnique({
      where: { publicId },
      include: { uploadedFile: true },
    });
    originalStorageKey = uploadedExperiment.uploadedFile.storageKey;

    const invalid = await supertest(app)
      .post(`/api/research/experiments/${publicId}/algorithm-runs`)
      .set('Cookie', cookie)
      .send({ algorithm: 'REED_SOLOMON', seed: 1 });
    assert.equal(invalid.status, 400);

    const reedSolomonQueued = await supertest(app)
      .post(`/api/research/experiments/${publicId}/algorithm-runs`)
      .set('Cookie', cookie)
      .send({
        algorithm: 'REED_SOLOMON',
        parityLength: 16,
        mode: 'NUCLEOTIDE_SUBSTITUTIONS',
        rate: 0.01,
        seed: 938,
      });
    assert.equal(reedSolomonQueued.status, 202);
    assert.equal(reedSolomonQueued.body.algorithmRun.status, 'PENDING');
    worker = spawn(process.execPath, [
      path.resolve(__dirname, '../src/workers/researchWorker.js'),
    ], {
      cwd: path.resolve(__dirname, '..'),
      env: process.env,
      stdio: 'ignore',
    });
    const reedSolomonResult = await waitForAlgorithmRun(
      publicId,
      reedSolomonQueued.body.algorithmRun.id,
      cookie,
    );
    const reedSolomon = { body: reedSolomonResult.body };
    assert.equal(reedSolomonResult.status, 200);
    assert.equal(reedSolomon.body.algorithmRun.success, true);
    assert.equal(reedSolomon.body.algorithmRun.recoveredSha256, reedSolomon.body.algorithmRun.originalSha256);
    assert.equal(
      reedSolomon.body.algorithmRun.encodedNucleotideCount,
      reedSolomon.body.algorithmRun.encodedByteLength * 4,
    );
    assert.equal(
      reedSolomon.body.algorithmRun.storageOverhead,
      (reedSolomon.body.algorithmRun.encodedNucleotideCount - reedSolomon.body.algorithmRun.originalByteLength) /
        reedSolomon.body.algorithmRun.originalByteLength,
    );

    const fountainQueued = await supertest(app)
      .post(`/api/research/experiments/${publicId}/algorithm-runs`)
      .set('Cookie', cookie)
      .send({
        algorithm: 'FOUNTAIN',
        symbolSize: 4,
        overhead: 4,
        dropoutRate: 0.1,
        seed: 2921,
      });
    assert.equal(fountainQueued.status, 202);
    assert.equal(await processNextAlgorithmRun(prisma), true);
      const fountainResult = await waitForAlgorithmRun(
        publicId,
        fountainQueued.body.algorithmRun.id,
        cookie,
      );
    const fountain = { body: fountainResult.body };
    assert.equal(fountainResult.status, 200);
    assert.equal(fountain.body.algorithmRun.success, true);

    const caarQueued = await supertest(app)
      .post(`/api/research/experiments/${publicId}/algorithm-runs`)
      .set('Cookie', cookie)
      .send({
        algorithm: 'CAAR',
        symbolSize: 4,
        overhead: 0.2,
        fixedOverhead: 0.2,
        minimumOverhead: 0.1,
        maximumOverhead: 2,
        safetyFactor: 1.5,
        dropoutRate: 0.2,
        seed: 3821,
      });
    assert.equal(caarQueued.status, 202);
    assert.equal(await processNextAlgorithmRun(prisma), true);
      const caarResult = await waitForAlgorithmRun(
        publicId,
        caarQueued.body.algorithmRun.id,
        cookie,
      );
    const caar = { body: caarResult.body };
    assert.equal(caarResult.status, 200);
    assert.equal(caar.body.algorithmRun.algorithmName, 'CAAR_ADAPTIVE_REDUNDANCY');
    assert.equal(typeof caar.body.algorithmRun.statistics.adaptiveRun.success, 'boolean');
    assert.equal(typeof caar.body.algorithmRun.statistics.fixedBaselineRun.success, 'boolean');
    assert.ok(caar.body.algorithmRun.configuration.selectedAdaptiveOverhead > 0.2);

    const runs = await supertest(app)
      .get(`/api/research/experiments/${publicId}/algorithm-runs`)
      .set('Cookie', cookie);
    assert.equal(runs.status, 200);
    assert.equal(runs.body.algorithmRuns.length, 3);
    const savedRun = await prisma.algorithmRun.findUnique({
      where: { id: reedSolomon.body.algorithmRun.id },
      include: { correctionAttempts: true, performanceMetrics: true },
    });
    assert.equal(savedRun.success, true);
    assert.equal(savedRun.correctionAttempts.length, 1);
    assert.ok(savedRun.performanceMetrics.some((metric) => metric.metricName === 'BIT_ERROR_RATE'));
    assert.equal(savedRun.storageOverhead > 0, true);

    const metrics = await supertest(app)
      .get(`/api/research/experiments/${publicId}/metrics`)
      .set('Cookie', cookie);
    assert.equal(metrics.status, 200);
    assert.equal(metrics.body.totalAlgorithmRuns, 3);
    assert.equal(
      metrics.body.successfulRuns,
      [reedSolomon, fountain, caar].filter((response) => response.body.algorithmRun.success).length,
    );
    assert.equal(metrics.body.algorithms.length, 3);

    const dashboard = await supertest(app)
      .get('/api/research/dashboard')
      .set('Cookie', cookie);
    assert.equal(dashboard.status, 200);
    assert.ok(dashboard.body.summary.experimentCount >= 1);
    assert.ok(dashboard.body.summary.totalAlgorithmRuns >= 3);
    assert.equal(
      dashboard.body.recentExperiments.some((item) => item.publicId === publicId),
      true,
    );

    const download = await supertest(app)
      .get(`/api/research/experiments/${publicId}/algorithm-runs/${reedSolomon.body.algorithmRun.id}/download`)
      .set('Cookie', cookie);
    assert.equal(download.status, 200);
    const downloadedContent = Buffer.isBuffer(download.body)
      ? download.body
      : Buffer.from(download.text || '');
    assert.deepEqual(downloadedContent, content);

    outsider = await prisma.user.create({
      data: {
        name: 'Algorithm Outsider',
        email: `algorithm-outsider-${Date.now()}@example.test`,
        passwordHash: await bcrypt.hash('OutsiderPassword123!', 12),
        role: 'READER',
        status: 'APPROVED',
      },
    });
    const outsiderToken = jwt.sign(
      { sub: outsider.id, role: outsider.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h' },
    );
    const unauthorizedDownload = await supertest(app)
      .get(`/api/research/experiments/${publicId}/algorithm-runs/${reedSolomon.body.algorithmRun.id}/download`)
      .set('Cookie', `dna_token=${outsiderToken}`);
    assert.equal(unauthorizedDownload.status, 404);
    const unauthorizedMetrics = await supertest(app)
      .get(`/api/research/experiments/${publicId}/metrics`)
      .set('Cookie', `dna_token=${outsiderToken}`);
    assert.equal(unauthorizedMetrics.status, 404);

    const experiment = await prisma.researchExperiment.findUnique({
      where: { publicId },
      include: { uploadedFile: true, algorithmRuns: true },
    });
    originalStorageKey = experiment.uploadedFile.storageKey;
    recoveredKeys = experiment.algorithmRuns
      .map((run) => run.recoveredStorageKey)
      .filter(Boolean);
  } finally {
    if (worker && worker.exitCode === null && worker.signalCode === null) {
      const workerExit = once(worker, 'exit');
      worker.kill('SIGTERM');
      await workerExit;
    }
    if (publicId) {
      const experiment = await prisma.researchExperiment.findUnique({ where: { publicId } });
      if (experiment) await prisma.researchExperiment.delete({ where: { id: experiment.id } });
    }
    const originalStorage = new LocalFileStorage(path.resolve(__dirname, '../storage/originals'));
    const recoveredStorage = new LocalFileStorage(path.resolve(__dirname, '../storage/recovered'));
    if (originalStorageKey) await originalStorage.remove(originalStorageKey);
    for (const storageKey of recoveredKeys) await recoveredStorage.remove(storageKey);
    if (outsider) await prisma.user.delete({ where: { id: outsider.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test('owner can estimate, run, inspect and export a paired statistical evaluation', async () => {
  const email = `evaluation-${Date.now()}@example.test`;
  const password = 'EvaluationTest123!';
  const user = await prisma.user.create({
    data: {
      name: 'Evaluation Test',
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: 'READER',
      status: 'APPROVED',
    },
  });
  let publicId = null;
  let evaluationPublicId = null;
  let currentEvaluationPublicId = null;
  let originalStorageKey = null;
  let outsider = null;

  try {
    const login = await supertest(app).post('/api/auth/login').send({ email, password });
    assert.equal(login.status, 200);
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const content = Buffer.from('Paired statistical evaluation fixture.');
    const upload = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', content, { filename: 'evaluation.txt', contentType: 'text/plain' });
    assert.equal(upload.status, 201);
    publicId = upload.body.experiment.publicId;
    const uploadedExperiment = await prisma.researchExperiment.findUnique({
      where: { publicId },
      include: { uploadedFile: true },
    });
    originalStorageKey = uploadedExperiment.uploadedFile.storageKey;

    const configuration = {
      experimentPublicIds: [publicId],
      methods: ['BASELINE', 'REED_SOLOMON', 'FOUNTAIN', 'CAAR'],
      channelTypes: ['DROPOUT'],
      errorRatesPercent: [0, 5],
      trialCount: 2,
      seed: 782,
      options: {
        reedSolomonParityLength: 16,
        fountainSymbolSize: 8,
        fountainOverhead: 1.5,
        caarMinimumOverhead: 0.1,
        caarMaximumOverhead: 5,
        caarSafetyFactor: 1.5,
        caarCalibrationMode: 'DECODER_AWARE',
      },
    };
    const estimate = await supertest(app)
      .post('/api/research/evaluations/estimate')
      .set('Cookie', cookie)
      .send(configuration);
    assert.equal(estimate.status, 200);
    assert.equal(estimate.body.workload.plannedTrialCount, 16);
    assert.equal(estimate.body.workload.unsupportedTrialCount, 2);

    const evaluationCountBefore = await prisma.researchEvaluation.count({
      where: { ownerId: user.id },
    });
    const overLimit = await supertest(app)
      .post('/api/research/evaluations/estimate')
      .set('Cookie', cookie)
      .send({
        ...configuration,
        methods: ['BASELINE', 'REED_SOLOMON'],
        channelTypes: ['SUBSTITUTION', 'INSERTION', 'DELETION', 'DROPOUT'],
        errorRatesPercent: [0, 1, 2, 3, 4, 5],
        trialCount: 200,
      });
    assert.equal(overLimit.status, 400);
    assert.match(overLimit.body.error, /maximum is 1000/);
    assert.equal(await prisma.researchEvaluation.count({ where: { ownerId: user.id } }), evaluationCountBefore);

    const created = await supertest(app)
      .post('/api/research/evaluations')
      .set('Cookie', cookie)
      .send(configuration);
    assert.equal(created.status, 202);
    evaluationPublicId = created.body.evaluation.publicId;
    assert.equal(created.body.evaluation.plannedTrialCount, 16);
    assert.equal(created.body.evaluation.configuration.options.caarCalibrationMode, 'DECODER_AWARE');

    let processedCount = 0;
    while (processedCount < 20 && await processNextEvaluationTrial(prisma)) {
      processedCount += 1;
    }
    const trialStatuses = await prisma.evaluationTrial.groupBy({
      by: ['status'],
      where: { evaluation: { publicId: evaluationPublicId } },
      _count: { _all: true },
    });
    assert.equal(processedCount, 14, JSON.stringify(trialStatuses));

    const details = await supertest(app)
      .get(`/api/research/evaluations/${evaluationPublicId}`)
      .set('Cookie', cookie);
    assert.equal(details.status, 200);
    assert.equal(details.body.evaluation.status, 'COMPLETED');
    assert.equal(details.body.evaluation.completedTrialCount, 14);
    assert.equal(details.body.evaluation.failedTrialCount, 0);
    assert.equal(details.body.evaluation.unsupportedCount, 2);
    assert.equal(details.body.evaluation.trials.length, 16);
    assert.equal(details.body.evaluation.summary.length, 8);

    const trials = details.body.evaluation.trials;
    const unsupported = trials.filter((trial) => trial.status === 'UNSUPPORTED');
    assert.equal(unsupported.length, 2);
    assert.ok(unsupported.every((trial) => trial.metrics === null));
    const paired = trials.filter((trial) => trial.trialIndex === 0 && trial.conditionKey === 'DROPOUT:0');
    assert.equal(new Set(paired.map((trial) => trial.channelSeed)).size, 1);
    assert.ok(trials
      .filter((trial) => trial.status === 'COMPLETED')
      .every((trial) =>
        typeof trial.metrics.requestedErrorRate === 'number' &&
        typeof trial.metrics.realizedErrorCount === 'number' &&
        typeof trial.metrics.realizedErrorRate === 'number'));
    const caarTrials = trials.filter((trial) => trial.method === 'CAAR');
    assert.equal(caarTrials.length, 4);
    assert.ok(caarTrials.every((trial) =>
      trial.configuration.options.caarCalibrationMode === 'DECODER_AWARE' &&
      trial.details.caar.calibrationMode === 'DECODER_AWARE' &&
      trial.details.caar.calibration.selectedCandidate === 'CURRENT'));
    assert.ok(caarTrials.every((trial) =>
      typeof trial.metrics.caarAdaptiveRecoverySuccess === 'boolean' &&
      typeof trial.metrics.caarFixedRecoverySuccess === 'boolean' &&
      typeof trial.metrics.caarAdaptiveDecodeCompletion === 'boolean' &&
      typeof trial.metrics.caarFixedDecodeCompletion === 'boolean' &&
      (trial.metrics.caarAdaptiveRecoverySuccess
        ? trial.metrics.caarAdaptiveRecoveredSha256 === trial.originalSha256
        : trial.metrics.caarAdaptiveRecoveredSha256 === null) &&
      (trial.metrics.caarFixedRecoverySuccess
        ? trial.metrics.caarFixedRecoveredSha256 === trial.originalSha256
        : trial.metrics.caarFixedRecoveredSha256 === null) &&
      trial.metrics.caarAdaptiveRecoveredSha256 ===
        trial.details.caar.adaptive.recoveredSha256 &&
      trial.metrics.caarFixedRecoveredSha256 ===
        trial.details.caar.fixed.recoveredSha256 &&
      typeof trial.metrics.caarAdaptiveDecoderDiagnostics.peelingDecoderCompleted === 'boolean' &&
      typeof trial.metrics.caarFixedDecoderDiagnostics.peelingDecoderCompleted === 'boolean' &&
      typeof trial.metrics.caarAdaptiveDecoderDiagnostics.decoderStatus === 'string' &&
      typeof trial.metrics.caarFixedDecoderDiagnostics.decoderStatus === 'string' &&
      typeof trial.metrics.caarFixedRealizedErrorCount === 'number' &&
      trial.details.caar.adaptive.preChannelConstraintMetrics.encodedStrandCount > 0 &&
      trial.details.caar.fixed.preChannelConstraintMetrics.encodedStrandCount > 0));
    const fountainTrials = trials.filter((trial) => trial.method === 'FOUNTAIN');
    assert.ok(fountainTrials.every((trial) => {
      const diagnostics = trial.metrics.fountainDecoderDiagnostics;
      return diagnostics.sourceSymbolCount > 0 &&
        diagnostics.encodedSymbolCount >= diagnostics.sourceSymbolCount &&
        diagnostics.receivedSymbolCount + trial.metrics.droppedStrandCount ===
          diagnostics.encodedSymbolCount &&
        diagnostics.unresolvedSourceSymbolCount ===
          diagnostics.sourceSymbolCount - diagnostics.recoveredSourceSymbolCount &&
        typeof diagnostics.decoderStatus === 'string' &&
        typeof diagnostics.decoderCompleted === 'boolean' &&
        typeof diagnostics.eliminationOperationCount === 'number' &&
        diagnostics.decoderCompleted === trial.metrics.decodeCompletion &&
        JSON.stringify(diagnostics) === JSON.stringify(trial.details.fountainDecoderDiagnostics);
    }));
    const dropoutZeroCaarSummary = details.body.evaluation.summary.find((summary) =>
      summary.method === 'CAAR' && summary.conditionKey === 'DROPOUT:0');
    const dropoutZeroCaarTrials = caarTrials.filter((trial) => trial.conditionKey === 'DROPOUT:0');
    assert.equal(dropoutZeroCaarSummary.caarPairedTrialCount, 2);
    assert.equal(
      dropoutZeroCaarSummary.caarAdaptiveOnlySuccessCount +
        dropoutZeroCaarSummary.caarFixedOnlySuccessCount +
        dropoutZeroCaarSummary.caarBothSuccessCount +
        dropoutZeroCaarSummary.caarBothFailedCount,
      2,
    );
    assert.equal(
      dropoutZeroCaarSummary.caarPairedSuccessRateDifferenceConfidenceInterval95,
      null,
    );
    assert.equal(
      dropoutZeroCaarSummary.caarPairedSuccessRateDifferenceIntervalStatus,
      'NOT_ESTIMATED_PAIRED_BINARY',
    );
    assert.equal(dropoutZeroCaarSummary.metrics.caarRecoveryDifference.confidenceInterval95, null);
    assert.equal(
      dropoutZeroCaarSummary.caarAdaptiveRecoveryRate,
      dropoutZeroCaarTrials.filter((trial) => trial.metrics.caarAdaptiveRecoverySuccess).length / 2,
    );
    assert.equal(
      dropoutZeroCaarSummary.caarFixedRecoveryRate,
      dropoutZeroCaarTrials.filter((trial) => trial.metrics.caarFixedRecoverySuccess).length / 2,
    );
    assert.equal(dropoutZeroCaarSummary.binaryMetricSampleCounts.caarAdaptiveRecoverySuccess, 2);
    const persistedCaarTrial = await prisma.evaluationTrial.findFirst({
      where: { evaluation: { publicId: evaluationPublicId }, method: 'CAAR' },
    });
    assert.equal(typeof persistedCaarTrial.metrics.caarFixedRecoverySuccess, 'boolean');
    assert.ok(persistedCaarTrial.details.caar.fixed.channel.inputNucleotideCount > 0);

    const rawCsv = await supertest(app)
      .get(`/api/research/evaluations/${evaluationPublicId}/export?format=csv&scope=trials`)
      .set('Cookie', cookie);
    assert.equal(rawCsv.status, 200);
    assert.match(rawCsv.text, /datasetSha256,trialIndex,method,conditionKey,channelType/);
    assert.match(rawCsv.text, /evaluationAlgorithmConfigurationJson/);
    assert.match(rawCsv.text, /caarCalibrationMode/);
    assert.match(rawCsv.text, /evaluationConstraintConfigurationJson/);
    assert.match(rawCsv.text, /trialConfigurationJson/);
    assert.match(rawCsv.text, /masterSeed,channelSeed,algorithmSeed/);
    assert.match(rawCsv.text, /realizedErrorCount,realizedErrorRate/);
    assert.match(rawCsv.text, /caarAdaptiveRecoveredSha256,caarAdaptiveDecodeCompletion/);
    assert.match(rawCsv.text, /caarFixedRecoveredSha256,caarFixedDecodeCompletion/);
    assert.match(rawCsv.text, /fountainDecoderDiagnosticsJson/);
    assert.match(rawCsv.text, /decoderStatus/);
    assert.match(rawCsv.text, /eliminationOperationCount/);
    assert.match(rawCsv.text, /caarAdaptiveDecoderDiagnosticsJson/);
    assert.match(rawCsv.text, /caarFixedDecoderDiagnosticsJson/);
    assert.match(rawCsv.text, /""methods""/);
    assert.match(rawCsv.text, new RegExp(uploadedExperiment.uploadedFile.sha256));
    assert.equal(rawCsv.text.split('\r\n').length, 17);

    const summaryCsv = await supertest(app)
      .get(`/api/research/evaluations/${evaluationPublicId}/export?format=csv&scope=summary`)
      .set('Cookie', cookie);
    assert.equal(summaryCsv.status, 200);
    assert.match(summaryCsv.text, /recoverySuccessWilson95Lower/);
    assert.match(summaryCsv.text, /exactReconstructionSuccessCount/);
    assert.match(summaryCsv.text, /decodeCompletionWilson95Upper/);
    assert.match(summaryCsv.text, /caarAdaptiveSuccessCount/);
    assert.match(summaryCsv.text, /caarFixedSuccessCount/);
    assert.match(summaryCsv.text, /caarPairedTrialCount/);
    assert.match(summaryCsv.text, /caarAdaptiveOnlySuccessCount/);
    assert.match(summaryCsv.text, /caarFixedOnlySuccessCount/);
    assert.match(summaryCsv.text, /caarBothSuccessCount/);
    assert.match(summaryCsv.text, /caarBothFailedCount/);
    assert.match(summaryCsv.text, /caarPairedSuccessRateDifferenceCI95Status/);
    assert.match(summaryCsv.text, /NOT_ESTIMATED_PAIRED_BINARY/);
    assert.match(summaryCsv.text, /confidenceInterval95Status/);
    assert.match(summaryCsv.text, /realizedErrorRateMean/);

    const jsonExport = await supertest(app)
      .get(`/api/research/evaluations/${evaluationPublicId}/export?format=json&scope=trials`)
      .set('Cookie', cookie);
    assert.equal(jsonExport.status, 200);
    assert.equal(jsonExport.body.evaluation.trials.length, 16);
    assert.equal(jsonExport.body.summary.length, 8);
    const exportedCaarTrial = jsonExport.body.evaluation.trials.find((trial) =>
      trial.method === 'CAAR');
    assert.ok(Object.hasOwn(exportedCaarTrial, 'recoveredSha256'));
    assert.equal(
      exportedCaarTrial.metrics.caarAdaptiveRecoveredSha256,
      exportedCaarTrial.details.caar.adaptive.recoveredSha256,
    );
    assert.equal(
      exportedCaarTrial.recoveredSha256,
      exportedCaarTrial.metrics.caarAdaptiveRecoveredSha256,
    );
    assert.equal(
      exportedCaarTrial.metrics.caarFixedRecoveredSha256,
      exportedCaarTrial.details.caar.fixed.recoveredSha256,
    );
    const exportedFountainTrial = jsonExport.body.evaluation.trials.find((trial) =>
      trial.method === 'FOUNTAIN');
    assert.equal(
      exportedFountainTrial.metrics.fountainDecoderDiagnostics.unresolvedSourceSymbolCount,
      exportedFountainTrial.details.fountainDecoderDiagnostics.unresolvedSourceSymbolCount,
    );
    assert.deepEqual(
      exportedFountainTrial.metrics.fountainDecoderDiagnostics,
      exportedFountainTrial.details.fountainDecoderDiagnostics,
    );
    assert.equal(
      typeof exportedFountainTrial.details.fountainDecoderDiagnostics.decoderStatus,
      'string',
    );
    const csvTrials = parseCsv(rawCsv.text);
    const caarCsvTrial = csvTrials.find((trial) => trial.method === 'CAAR');
    assert.equal(
      JSON.parse(caarCsvTrial.evaluationAlgorithmConfigurationJson).options.caarCalibrationMode,
      'DECODER_AWARE',
    );
    assert.deepEqual(JSON.parse(caarCsvTrial.metricsJson), exportedCaarTrial.metrics);
    assert.deepEqual(JSON.parse(caarCsvTrial.detailsJson), exportedCaarTrial.details);
    assert.equal(exportedCaarTrial.details.caar.calibrationMode, 'DECODER_AWARE');
    assert.equal(
      caarCsvTrial.caarAdaptiveRecoveredSha256,
      exportedCaarTrial.metrics.caarAdaptiveRecoveredSha256 ?? '',
    );
    assert.equal(
      caarCsvTrial.caarFixedRecoveredSha256,
      exportedCaarTrial.metrics.caarFixedRecoveredSha256 ?? '',
    );
    const fountainCsvTrial = csvTrials.find((trial) => trial.method === 'FOUNTAIN');
    assert.deepEqual(JSON.parse(fountainCsvTrial.metricsJson), exportedFountainTrial.metrics);
    assert.deepEqual(JSON.parse(fountainCsvTrial.detailsJson), exportedFountainTrial.details);
    assert.deepEqual(
      JSON.parse(fountainCsvTrial.fountainDecoderDiagnosticsJson),
      exportedFountainTrial.metrics.fountainDecoderDiagnostics,
    );

    const currentConfiguration = {
      ...configuration,
      methods: ['BASELINE', 'CAAR'],
      errorRatesPercent: [0],
      trialCount: 2,
      options: { ...configuration.options, caarCalibrationMode: 'CURRENT' },
    };
    const currentEstimate = await supertest(app)
      .post('/api/research/evaluations/estimate')
      .set('Cookie', cookie)
      .send(currentConfiguration);
    assert.equal(currentEstimate.status, 200);
    assert.equal(currentEstimate.body.configuration.options.caarCalibrationMode, 'CURRENT');
    const currentCreated = await supertest(app)
      .post('/api/research/evaluations')
      .set('Cookie', cookie)
      .send(currentConfiguration);
    assert.equal(currentCreated.status, 202);
    currentEvaluationPublicId = currentCreated.body.evaluation.publicId;
    assert.equal(
      currentCreated.body.evaluation.configuration.options.caarCalibrationMode,
      'CURRENT',
    );
    const currentTrials = await prisma.evaluationTrial.findMany({
      where: { evaluation: { publicId: currentEvaluationPublicId } },
    });
    assert.equal(currentTrials.length, 4);
    assert.ok(currentTrials.every((trial) =>
      trial.configuration.options.caarCalibrationMode === 'CURRENT'));

    outsider = await prisma.user.create({
      data: {
        name: 'Evaluation Outsider',
        email: `evaluation-outsider-${Date.now()}@example.test`,
        passwordHash: await bcrypt.hash('OutsiderPassword123!', 12),
        role: 'READER',
        status: 'APPROVED',
      },
    });
    const outsiderToken = jwt.sign(
      { sub: outsider.id, role: outsider.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h' },
    );
    const unauthorizedDetails = await supertest(app)
      .get(`/api/research/evaluations/${evaluationPublicId}`)
      .set('Cookie', `dna_token=${outsiderToken}`);
    assert.equal(unauthorizedDetails.status, 404);
    const unauthorizedExport = await supertest(app)
      .get(`/api/research/evaluations/${evaluationPublicId}/export?format=json`)
      .set('Cookie', `dna_token=${outsiderToken}`);
    assert.equal(unauthorizedExport.status, 404);

  } finally {
    if (currentEvaluationPublicId) {
      await prisma.researchEvaluation.deleteMany({
        where: { publicId: currentEvaluationPublicId },
      });
    }
    if (evaluationPublicId) {
      await prisma.researchEvaluation.deleteMany({ where: { publicId: evaluationPublicId } });
    }
    if (publicId) {
      const experiment = await prisma.researchExperiment.findUnique({ where: { publicId } });
      if (experiment) await prisma.researchExperiment.delete({ where: { id: experiment.id } });
    }
    if (originalStorageKey) {
      await new LocalFileStorage(path.resolve(__dirname, '../storage/originals')).remove(originalStorageKey);
    }
    if (outsider) await prisma.user.delete({ where: { id: outsider.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test('encoding persists biological analysis and can reject violating sequences', async () => {
  const email = `constraints-${Date.now()}@example.test`;
  const password = 'ConstraintTest123!';
  const user = await prisma.user.create({
    data: {
      name: 'Constraint Test',
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: 'READER',
      status: 'APPROVED',
    },
  });
  let experimentId = null;
  let storageKey = null;
  let reportId = null;
  let reportStorageKey = null;

  try {
    const login = await supertest(app).post('/api/auth/login').send({ email, password });
    assert.equal(login.status, 200);
    const cookie = login.headers['set-cookie'][0].split(';')[0];

    const upload = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', Buffer.from('0'.repeat(100)), { filename: 'constraint.txt', contentType: 'text/plain' });
    assert.equal(upload.status, 201);
    experimentId = upload.body.experiment.publicId;

    const invalidConfig = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/encode`)
      .set('Cookie', cookie)
      .send({ constraints: { minGcPercent: 80, maxGcPercent: 20 } });
    assert.equal(invalidConfig.status, 400);
    const stillPending = await prisma.researchExperiment.findUnique({
      where: { publicId: experimentId },
      include: { encodingJob: true },
    });
    assert.equal(stillPending.status, 'PENDING');
    assert.equal(stillPending.encodingJob.status, 'PENDING');

    const rejected = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/encode`)
      .set('Cookie', cookie)
      .send({
        constraints: {
          minGcPercent: 40,
          maxGcPercent: 60,
          maxHomopolymerLength: 3,
          policy: 'REJECT',
        },
      });
    assert.equal(rejected.status, 422);
    assert.equal(rejected.body.experiment.status, 'FAILED');
    assert.equal(rejected.body.experiment.encoding.constraintReport.invalidSequenceCount > 0, true);
    assert.equal(rejected.body.experiment.encoding.chunks.some((chunk) => !chunk.isValid), true);
    const blockedRecovery = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/decode`)
      .set('Cookie', cookie);
    assert.equal(blockedRecovery.status, 409);

    const details = await prisma.researchExperiment.findUnique({
      where: { publicId: experimentId },
      include: { uploadedFile: true, encodingJob: { include: { chunks: true } } },
    });
    storageKey = details.uploadedFile.storageKey;
    assert.equal(details.encodingJob.constraintConfig.policy, 'REJECT');
    assert.equal(details.encodingJob.constraintReport.invalidSequenceCount > 0, true);

    const reportOnlyUpload = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', Buffer.from('0'.repeat(100)), { filename: 'report.txt', contentType: 'text/plain' });
    assert.equal(reportOnlyUpload.status, 201);
    reportId = reportOnlyUpload.body.experiment.publicId;
    const reportUpload = await prisma.researchExperiment.findUnique({
      where: { publicId: reportId },
      include: { uploadedFile: true },
    });
    reportStorageKey = reportUpload.uploadedFile.storageKey;
    const reportOnly = await supertest(app)
      .post(`/api/research/experiments/${reportId}/encode`)
      .set('Cookie', cookie)
      .send({ constraints: { minGcPercent: 40, maxGcPercent: 60, policy: 'REPORT' } });
    assert.equal(reportOnly.status, 200);
    assert.equal(reportOnly.body.experiment.encoding.constraintReport.invalidSequenceCount > 0, true);
    assert.equal(reportOnly.body.experiment.encoding.status, 'COMPLETED');

    const reportExperiment = await prisma.researchExperiment.findUnique({ where: { publicId: reportId } });
    await prisma.researchExperiment.delete({ where: { id: reportExperiment.id } });
  } finally {
    if (experimentId) {
      const experiment = await prisma.researchExperiment.findUnique({ where: { publicId: experimentId } });
      if (experiment) await prisma.researchExperiment.delete({ where: { id: experiment.id } });
    }
    if (storageKey) {
      await new LocalFileStorage(path.resolve(__dirname, '../storage/originals')).remove(storageKey);
    }
    if (reportId) {
      const reportExperiment = await prisma.researchExperiment.findUnique({ where: { publicId: reportId } });
      if (reportExperiment) await prisma.researchExperiment.delete({ where: { id: reportExperiment.id } });
    }
    if (reportStorageKey) {
      await new LocalFileStorage(path.resolve(__dirname, '../storage/originals')).remove(reportStorageKey);
    }
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test('repeated invalid sign-in attempts are rate limited', async () => {
  let limitedResponse = null;
  for (let attempt = 0; attempt < 11; attempt += 1) {
    limitedResponse = await supertest(app)
      .post('/api/auth/login')
      .send({ email: `missing-${attempt}@example.test`, password: 'InvalidPassword123!' });
    if (attempt < 10) assert.equal(limitedResponse.status, 401);
  }
  assert.equal(limitedResponse.status, 429);
});
