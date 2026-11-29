const test = require('node:test');
const assert = require('node:assert/strict');
const {
  wilsonInterval,
  summarizeContinuous,
  summarizeEvaluationTrials,
} = require('../src/research/evaluationStatistics');

test('calculates Wilson intervals for binary outcomes and rejects empty samples', () => {
  const interval = wilsonInterval(0, 10);
  assert.equal(interval.method, 'WILSON_SCORE');
  assert.equal(interval.lower, 0);
  assert.ok(interval.upper > 0 && interval.upper < 1);
  assert.equal(wilsonInterval(0, 0), null);
});

test('summarizes continuous metrics with sample-specific Student-t intervals', () => {
  const summary = summarizeContinuous([1, 2, 3, null, Number.NaN]);
  assert.equal(summary.sampleCount, 3);
  assert.equal(summary.mean, 2);
  assert.equal(summary.standardDeviation, 1);
  assert.equal(summary.median, 2);
  assert.equal(summary.confidenceInterval95.method, 'STUDENT_T_MEAN');
  assert.equal(summarizeContinuous([4]).confidenceInterval95, null);
  assert.equal(summarizeContinuous([null]).mean, null);
});

test('retains failed and unsupported trials without treating unsupported as a decoding failure', () => {
  const summaries = summarizeEvaluationTrials([
    {
      experimentId: 7,
      method: 'BASELINE',
      conditionKey: 'SUBSTITUTION:5',
      status: 'COMPLETED',
      metrics: {
        recoverySuccess: true,
        exactFileReconstruction: true,
        decodeCompletion: true,
        encodingTimeMs: 2,
      },
    },
    {
      experimentId: 7,
      method: 'BASELINE',
      conditionKey: 'SUBSTITUTION:5',
      status: 'FAILED',
      metrics: null,
    },
    {
      experimentId: 7,
      method: 'BASELINE',
      conditionKey: 'SUBSTITUTION:5',
      status: 'UNSUPPORTED',
      metrics: null,
    },
  ]);
  const summary = summaries[0];
  assert.equal(summary.plannedTrialCount, 3);
  assert.equal(summary.attemptedTrialCount, 2);
  assert.equal(summary.failedTrialCount, 1);
  assert.equal(summary.unsupportedTrialCount, 1);
  assert.equal(summary.successfulRecoveryCount, 1);
  assert.equal(summary.recoverySuccessRate, 0.5);
  assert.equal(summary.recoverySuccessWilson95.method, 'WILSON_SCORE');
  assert.equal(summary.binaryMetricSampleCounts.recoverySuccess, 2);
  assert.equal(summary.metrics.encodingTimeMs.sampleCount, 1);
  assert.equal(summary.metrics.bitErrorRate.mean, null);
});
