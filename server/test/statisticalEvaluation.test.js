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
  assert.equal(config.options.caarCalibrationMode, 'CURRENT');
  assert.equal(config.constraints.minGcPercent, 40);
  assert.throws(() => normalizeEvaluationRequest(request({
    constraints: { minGcPercent: 70, maxGcPercent: 60 },
  })), /GC content limits/);
  assert.throws(() => normalizeEvaluationRequest(request({ trialCount: 201 })), /Trial count/);
  assert.throws(() => normalizeEvaluationRequest(request({
    options: { reedSolomonParityLength: 255 },
  })), /parity length/);
  assert.throws(() => normalizeEvaluationRequest(request({
    options: { caarCalibrationMode: 'ADAPTIVE' },
  })), /CAAR calibration mode/);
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

  const decoderAwarePlan = buildEvaluationTrials(
    normalizeEvaluationRequest(request({
      methods: ['BASELINE', 'REED_SOLOMON', 'FOUNTAIN'],
      channelTypes: ['DROPOUT'],
      errorRatesPercent: [10],
      trialCount: 2,
      options: { caarCalibrationMode: 'DECODER_AWARE' },
    })),
    [dataset()],
  );
  assert.deepEqual(
    plan.trials.map(({ method, trialIndex, channelSeed, algorithmSeed }) =>
      [method, trialIndex, channelSeed, algorithmSeed]),
    decoderAwarePlan.trials.map(({ method, trialIndex, channelSeed, algorithmSeed }) =>
      [method, trialIndex, channelSeed, algorithmSeed]),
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

test('Fountain persists bounded decoder diagnostics for complete and incomplete zero-loss decoding', () => {
  const config = normalizeEvaluationRequest(request({
    methods: ['BASELINE', 'FOUNTAIN'],
    channelTypes: ['DROPOUT'],
    errorRatesPercent: [0],
    trialCount: 2,
    options: { fountainSymbolSize: 64, fountainOverhead: 1.5 },
  }));
  const plan = buildEvaluationTrials(config, [dataset()]);
  const originalBuffer = Buffer.from(Array.from(
    { length: 1070 },
    (_, index) => (index * 73 + 19) & 0xff,
  ));
  const fountainTrial = plan.trials.find((trial) => trial.method === 'FOUNTAIN');
  const run = (algorithmSeed, fountainOverhead = config.options.fountainOverhead) =>
    runAlgorithmTrial({
      originalBuffer,
      trial: {
        ...fountainTrial,
        algorithmSeed,
        channelSeed: 1000 + algorithmSeed,
      },
      options: { ...config.options, fountainOverhead },
      constraints: config.constraints,
    });

  const complete = run(1);
  assert.equal(complete.metrics.recoverySuccess, true);
  assert.equal(complete.recoveredSha256, complete.originalSha256);
  assert.deepEqual(complete.metrics.fountainDecoderDiagnostics, {
    sourceSymbolCount: 17,
    encodedSymbolCount: 43,
    receivedSymbolCount: 43,
    recoveredSourceSymbolCount: 17,
    unresolvedSourceSymbolCount: 0,
    unresolvedSourceSymbolIndices: [],
    unresolvedSourceSymbolIndicesTruncated: false,
    decoderStatus: 'PEELING_RECOVERED',
    decoderRank: null,
    residualVariableCount: null,
    residualEquationCount: null,
    eliminationOperationCount: 0,
    eliminationMemoryBytes: 0,
    coefficientEntryCount: null,
    firstExceededResourceLimit: null,
    eliminationAttempted: false,
    decoderCompleted: true,
    peelingDecoderCompleted: true,
  });

  const incomplete = run(5, 0);
  assert.equal(incomplete.metrics.recoverySuccess, false);
  assert.equal(incomplete.metrics.decodeCompletion, false);
  assert.equal(incomplete.metrics.realizedErrorCount, 0);
  assert.equal(incomplete.recoveredSha256, null);
  assert.equal(incomplete.details.fountainDecoderDiagnostics.decoderStatus, 'RANK_DEFICIENT');
  assert.ok(incomplete.details.fountainDecoderDiagnostics.decoderRank <
    incomplete.details.fountainDecoderDiagnostics.residualVariableCount);
  assert.equal(incomplete.details.fountainDecoderDiagnostics.decoderCompleted, false);
  assert.equal(incomplete.details.fountainDecoderDiagnostics.peelingDecoderCompleted, false);
  assert.equal(incomplete.details.fountainDecoderDiagnostics.sourceSymbolCount, 17);
  assert.equal(incomplete.details.fountainDecoderDiagnostics.encodedSymbolCount, 17);
  assert.equal(incomplete.details.fountainDecoderDiagnostics.receivedSymbolCount, 17);
  assert.ok(incomplete.details.fountainDecoderDiagnostics.unresolvedSourceSymbolCount > 0);
  assert.deepEqual(
    incomplete.metrics.fountainDecoderDiagnostics,
    incomplete.details.fountainDecoderDiagnostics,
  );
});

test('CAAR persists hashes and decode completion from each independent variant', () => {
  const config = normalizeEvaluationRequest(request({
    methods: ['BASELINE', 'CAAR'],
    channelTypes: ['DROPOUT'],
    errorRatesPercent: [0],
    trialCount: 2,
    options: {
      fountainSymbolSize: 64,
      fountainOverhead: 1.5,
      caarMinimumOverhead: 0.1,
      caarMaximumOverhead: 5,
      caarSafetyFactor: 1.5,
    },
  }));
  const trial = buildEvaluationTrials(config, [dataset()]).trials.find((item) =>
    item.method === 'CAAR');
  const originalBuffer = Buffer.from(Array.from(
    { length: 1070 },
    (_, index) => (index * 73 + 19) & 0xff,
  ));
  const outcome = runAlgorithmTrial({
    originalBuffer,
    trial: { ...trial, algorithmSeed: 1, channelSeed: 1001 },
    options: config.options,
    constraints: config.constraints,
  });

  assert.equal(outcome.metrics.caarAdaptiveRecoverySuccess, false);
  assert.equal(outcome.metrics.caarAdaptiveRecoveredSha256, null);
  assert.equal(outcome.metrics.caarAdaptiveDecodeCompletion, false);
  assert.equal(outcome.metrics.caarFixedRecoverySuccess, true);
  assert.equal(outcome.metrics.caarFixedRecoveredSha256, outcome.originalSha256);
  assert.equal(outcome.metrics.caarFixedDecodeCompletion, true);
  assert.equal(
    outcome.details.caar.adaptive.recoveredSha256,
    outcome.metrics.caarAdaptiveRecoveredSha256,
  );
  assert.equal(
    outcome.details.caar.fixed.recoveredSha256,
    outcome.metrics.caarFixedRecoveredSha256,
  );
  assert.equal(outcome.details.caar.adaptive.decoderDiagnostics.peelingDecoderCompleted, false);
  assert.equal(outcome.details.caar.fixed.decoderDiagnostics.peelingDecoderCompleted, true);
  assert.equal(outcome.details.caar.calibrationMode, 'CURRENT');
  assert.equal(outcome.details.caar.calibration, null);

  const failedBoth = runAlgorithmTrial({
    originalBuffer,
    trial: { ...trial, algorithmSeed: 1, channelSeed: 1001 },
    options: {
      ...config.options,
      fountainOverhead: 0,
      caarMinimumOverhead: 0,
      caarMaximumOverhead: 0,
    },
    constraints: config.constraints,
  });
  assert.equal(failedBoth.metrics.caarAdaptiveRecoverySuccess, false);
  assert.equal(failedBoth.metrics.caarFixedRecoverySuccess, false);
  assert.equal(failedBoth.metrics.caarAdaptiveRecoveredSha256, null);
  assert.equal(failedBoth.metrics.caarFixedRecoveredSha256, null);
  assert.equal(failedBoth.metrics.caarAdaptiveDecodeCompletion, false);
  assert.equal(failedBoth.metrics.caarFixedDecodeCompletion, false);
});

test('preserves no-feasible CAAR calibration as a distinct failed trial outcome', () => {
  const config = normalizeEvaluationRequest(request({
    methods: ['CAAR', 'FOUNTAIN'],
    channelTypes: ['DROPOUT'],
    errorRatesPercent: [100],
    trialCount: 2,
    options: { caarCalibrationMode: 'DECODER_AWARE' },
  }));
  const trial = buildEvaluationTrials(config, [dataset()]).trials.find((item) =>
    item.method === 'CAAR');
  const outcome = runAlgorithmTrial({
    originalBuffer: Buffer.from('tiny dataset'),
    trial,
    options: config.options,
    constraints: config.constraints,
  });

  assert.equal(outcome.status, 'FAILED');
  assert.equal(outcome.reasonCode, 'NO_FEASIBLE_CONFIGURATION');
  assert.equal(outcome.recoveredSha256, null);
  assert.equal(outcome.metrics, null);
  assert.equal(outcome.details.caarCalibrationMode, 'DECODER_AWARE');
  assert.equal(outcome.details.caarCalibration.selectedCandidate, 'NONE');
});

test('paired CAAR binary summaries report discordant and concordant outcomes without t intervals', () => {
  const cases = [
    {
      name: 'all adaptive failures and fixed successes',
      pairs: [[false, true], [false, true], [false, true]],
      counts: [0, 3, 0, 0],
      difference: -1,
    },
    {
      name: 'all fixed failures and adaptive successes',
      pairs: [[true, false], [true, false]],
      counts: [2, 0, 0, 0],
      difference: 1,
    },
    {
      name: 'both methods always successful',
      pairs: [[true, true], [true, true]],
      counts: [0, 0, 2, 0],
      difference: 0,
    },
    {
      name: 'both methods always failing',
      pairs: [[false, false], [false, false]],
      counts: [0, 0, 0, 2],
      difference: 0,
    },
    {
      name: 'mixed discordant and concordant pairs',
      pairs: [[true, false], [false, true], [true, true], [false, false]],
      counts: [1, 1, 1, 1],
      difference: 0,
    },
    {
      name: 'one-pair sample',
      pairs: [[false, true]],
      counts: [0, 1, 0, 0],
      difference: -1,
    },
  ];

  for (const testCase of cases) {
    const trials = testCase.pairs.map(([adaptive, fixed], trialIndex) => ({
      experimentId: 1,
      method: 'CAAR',
      conditionKey: 'DROPOUT:0',
      condition: { channelType: 'DROPOUT', requestedRate: 0 },
      trialIndex,
      status: 'COMPLETED',
      metrics: {
        caarAdaptiveRecoverySuccess: adaptive,
        caarFixedRecoverySuccess: fixed,
        caarRecoveryDifference: Number(adaptive) - Number(fixed),
      },
    }));
    const [summary] = summarizeEvaluationTrials(trials);

    assert.deepEqual([
      summary.caarAdaptiveOnlySuccessCount,
      summary.caarFixedOnlySuccessCount,
      summary.caarBothSuccessCount,
      summary.caarBothFailedCount,
    ], testCase.counts, testCase.name);
    assert.equal(summary.caarPairedTrialCount, testCase.pairs.length, testCase.name);
    assert.equal(summary.caarPairedSuccessRateDifference, testCase.difference, testCase.name);
    assert.equal(summary.caarPairedSuccessRateDifferenceConfidenceInterval95, null, testCase.name);
    assert.equal(
      summary.caarPairedSuccessRateDifferenceIntervalStatus,
      'NOT_ESTIMATED_PAIRED_BINARY',
      testCase.name,
    );
    assert.equal(summary.caarRecoveryDifference.mean, testCase.difference, testCase.name);
    assert.equal(summary.caarRecoveryDifference.confidenceInterval95, null, testCase.name);
    assert.equal(
      summary.metrics.caarRecoveryDifference.confidenceInterval95,
      null,
      testCase.name,
    );
    assert.equal(
      summary.metrics.caarRecoveryDifference.confidenceInterval95Status,
      'NOT_ESTIMATED_PAIRED_BINARY',
      testCase.name,
    );
  }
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
