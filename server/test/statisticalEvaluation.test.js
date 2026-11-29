const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizeEvaluationTrials } = require('../src/research/evaluationStatistics');
const {
  normalizeEvaluationRequest,
  estimateEvaluationWorkload,
  buildEvaluationTrials,
  calculateStorageMetrics,
  runAlgorithmTrial,
} = require('../src/research/statisticalEvaluation');

function request(overrides = {}) {
  return {
    experimentPublicIds: ['experiment-1'],
    methods: ['BASELINE', 'REED_SOLOMON'],
    channelTypes: ['SUBSTITUTION'],
    errorRatesPercent: [0, 5],
    seed: 12345,
    ...overrides,
  };
}

function dataset(overrides = {}) {
  return {
    id: 1,
    publicId: 'experiment-1',
    uploadedFile: {
      sizeBytes: 4,
      sha256: 'dataset-sha256',
    },
    ...overrides,
  };
}

test('normalizes default trial count and validates constraint settings', () => {
  const config = normalizeEvaluationRequest(request());
  assert.equal(config.trialCount, 30);
  assert.equal(config.constraints.minGcPercent, 40);
  assert.throws(() => normalizeEvaluationRequest(request({
    constraints: { minGcPercent: 70, maxGcPercent: 60 },
  })), /GC content limits/);
  assert.throws(() => normalizeEvaluationRequest(request({ trialCount: 201 })), /Trial count/);
  assert.throws(() => normalizeEvaluationRequest(request({
    options: { reedSolomonParityLength: 255 },
  })), /parity length/);
});

test('plans paired channel seeds and retains unsupported planned trials', () => {
  const config = normalizeEvaluationRequest(request({
    methods: ['BASELINE', 'REED_SOLOMON', 'FOUNTAIN'],
    channelTypes: ['DROPOUT'],
    errorRatesPercent: [10],
    trialCount: 2,
  }));
  const plan = buildEvaluationTrials(config, [dataset()]);
  assert.equal(plan.workload.plannedTrialCount, 6);
  assert.equal(plan.workload.unsupportedTrialCount, 2);

  const trialZero = plan.trials.filter((trial) => trial.trialIndex === 0);
  assert.equal(new Set(trialZero.map((trial) => trial.channelSeed)).size, 1);
  assert.equal(trialZero.find((trial) => trial.method === 'BASELINE').status, 'PENDING');
  assert.equal(trialZero.find((trial) => trial.method === 'REED_SOLOMON').status, 'UNSUPPORTED');
  assert.equal(trialZero.find((trial) => trial.method === 'FOUNTAIN').status, 'PENDING');

  const secondPlan = buildEvaluationTrials(config, [dataset()]);
  assert.deepEqual(
    plan.trials.map(({ channelSeed, algorithmSeed }) => [channelSeed, algorithmSeed]),
    secondPlan.trials.map(({ channelSeed, algorithmSeed }) => [channelSeed, algorithmSeed]),
  );
  assert.notEqual(
    trialZero.find((trial) => trial.method === 'BASELINE').algorithmSeed,
    trialZero.find((trial) => trial.method === 'FOUNTAIN').algorithmSeed,
  );
});

test('enforces the planned-row cap before creating trial records', () => {
  const config = normalizeEvaluationRequest(request({
    methods: ['BASELINE', 'REED_SOLOMON'],
    errorRatesPercent: [0, 1, 2, 3, 4],
    trialCount: 100,
  }));
  const data = dataset();
  assert.equal(estimateEvaluationWorkload(config, [data]).plannedTrialCount, 1000);
  const overLimitConfig = normalizeEvaluationRequest(request({
    methods: ['BASELINE', 'REED_SOLOMON'],
    errorRatesPercent: [0, 1, 2, 3, 4, 5],
    trialCount: 100,
  }));
  assert.throws(() => estimateEvaluationWorkload(overLimitConfig, [data]), /maximum is 1000/);
});

test('calculates bit-equivalent DNA storage, nucleotide expansion, and coding overhead separately', () => {
  assert.deepEqual(calculateStorageMetrics(8, 4, 2), {
    dnaBitEquivalentStorageOverheadPercent: 0,
    nucleotideExpansionFactor: 4,
    redundancyOverheadPercent: 100,
  });
  assert.deepEqual(calculateStorageMetrics(0, 0, 0), {
    dnaBitEquivalentStorageOverheadPercent: null,
    nucleotideExpansionFactor: null,
    redundancyOverheadPercent: null,
  });
});

test('runs independently seeded baseline trials reproducibly', () => {
  const config = normalizeEvaluationRequest(request({
    methods: ['BASELINE', 'REED_SOLOMON'],
    channelTypes: ['SUBSTITUTION'],
    errorRatesPercent: [5],
    trialCount: 2,
  }));
  const plan = buildEvaluationTrials(config, [dataset()]);
  const trial = plan.trials.find((item) =>
    item.method === 'BASELINE' && item.trialIndex === 0);
  const parameters = {
    originalBuffer: Buffer.from([0, 1, 2, 255]),
    trial,
    options: config.options,
    constraints: config.constraints,
  };

  const first = runAlgorithmTrial(parameters);
  const second = runAlgorithmTrial(parameters);
  assert.equal(first.status, 'COMPLETED');
  assert.equal(first.originalSha256, second.originalSha256);
  assert.equal(first.metrics.realizedErrorCount, second.metrics.realizedErrorCount);
  assert.equal(first.metrics.realizedErrorRate, second.metrics.realizedErrorRate);
  assert.equal(first.metrics.exactFileReconstruction, second.metrics.exactFileReconstruction);
});

test('CAAR records adaptive and fixed outcomes, fixed-channel metrics, and both pre-channel reports', () => {
  const config = normalizeEvaluationRequest(request({
    methods: ['BASELINE', 'CAAR'],
    channelTypes: ['DROPOUT'],
    errorRatesPercent: [10],
    trialCount: 2,
    options: {
      fountainSymbolSize: 2,
      fountainOverhead: 0.1,
      caarMinimumOverhead: 0.1,
      caarMaximumOverhead: 5,
      caarSafetyFactor: 1.5,
    },
  }));
  const plan = buildEvaluationTrials(config, [dataset()]);
  const trial = plan.trials.find((item) => item.method === 'CAAR' && item.trialIndex === 0);
  const outcome = runAlgorithmTrial({
    originalBuffer: Buffer.from([1, 2, 3, 4, 5, 6]),
    trial,
    options: config.options,
    constraints: config.constraints,
  });

  assert.equal(outcome.status, 'COMPLETED');
  assert.equal(typeof outcome.metrics.caarAdaptiveRecoverySuccess, 'boolean');
  assert.equal(typeof outcome.metrics.caarFixedRecoverySuccess, 'boolean');
  assert.equal(typeof outcome.metrics.caarFixedRealizedErrorCount, 'number');
  assert.equal(typeof outcome.metrics.caarFixedRealizedErrorRate, 'number');
  assert.equal(typeof outcome.metrics.caarFixedDroppedStrandCount, 'number');
  assert.equal(typeof outcome.metrics.caarFixedNucleotideErrorRate, 'number');
  assert.ok(outcome.details.caar.adaptive.preChannelConstraintMetrics.encodedStrandCount > 0);
  assert.ok(outcome.details.caar.fixed.preChannelConstraintMetrics.encodedStrandCount > 0);
  assert.equal(
    outcome.metrics.caarFixedInputNucleotideCount,
    outcome.details.caar.fixed.channel.inputNucleotideCount,
  );
  assert.equal(
    outcome.metrics.caarFixedRealizedErrorCount,
    outcome.details.caar.fixed.channel.realizedErrorCount,
  );
  assert.equal(
    outcome.metrics.caarFixedDroppedNucleotideCount,
    outcome.details.caar.fixed.channel.droppedNucleotideCount,
  );

  const summary = summarizeEvaluationTrials([{
    experimentId: 1,
    method: 'CAAR',
    conditionKey: trial.conditionKey,
    condition: trial.condition,
    status: outcome.status,
    metrics: outcome.metrics,
  }])[0];
  assert.equal(summary.caarPairedTrialCount, 1);
  assert.equal(summary.caarAdaptiveRecoveryRate, Number(outcome.metrics.caarAdaptiveRecoverySuccess));
  assert.equal(summary.caarFixedRecoveryRate, Number(outcome.metrics.caarFixedRecoverySuccess));
  assert.equal(summary.metrics.caarFixedRealizedErrorCount.mean, outcome.metrics.caarFixedRealizedErrorCount);
});

test('keeps unsupported CAAR channel conditions explicitly unsupported', () => {
  const config = normalizeEvaluationRequest(request({
    methods: ['BASELINE', 'CAAR'],
    channelTypes: ['INSERTION'],
    errorRatesPercent: [1],
    trialCount: 2,
  }));
  const { trials } = buildEvaluationTrials(config, [dataset()]);
  const caarTrials = trials.filter((trial) => trial.method === 'CAAR');
  assert.equal(caarTrials.length, 2);
  assert.ok(caarTrials.every((trial) =>
    trial.status === 'UNSUPPORTED' &&
    trial.reasonCode === 'CHANNEL_UNSUPPORTED'));
});
