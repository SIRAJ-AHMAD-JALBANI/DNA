const test = require('node:test');
const assert = require('node:assert/strict');
const { selectAdaptiveRedundancy } = require('../src/research/caar');
const { runCaarComparison } = require('../src/research/correction');

test('CAAR selection increases redundancy with estimated dropout and classifies channel', () => {
  const clean = selectAdaptiveRedundancy({ dropoutRate: 0 });
  const lossy = selectAdaptiveRedundancy({ dropoutRate: 0.2 });
  assert.equal(clean.channelClass, 'EXCELLENT');
  assert.equal(lossy.channelClass, 'POOR');
  assert.ok(lossy.selectedOverhead > clean.selectedOverhead);
  assert.equal(lossy.estimatedChannelReliability, 0.8);
});

test('CAAR respects configured minimum and maximum overhead bounds', () => {
  const low = selectAdaptiveRedundancy({
    dropoutRate: 0,
    minimumOverhead: 0.2,
    maximumOverhead: 0.6,
  });
  const high = selectAdaptiveRedundancy({
    dropoutRate: 1,
    minimumOverhead: 0.2,
    maximumOverhead: 0.6,
  });
  assert.equal(low.selectedOverhead, 0.2);
  assert.equal(high.selectedOverhead, 0.6);
  assert.throws(() => selectAdaptiveRedundancy({ dropoutRate: 1.2 }), /dropout rate/i);
  assert.throws(() => selectAdaptiveRedundancy({ minimumOverhead: 2, maximumOverhead: 1 }), /bounds/i);
});

test('CAAR executes adaptive and fixed fountain runs under identical configured channel conditions', () => {
  const original = Buffer.from('CAAR should measure both redundancy strategies on this fixture.');
  const result = runCaarComparison(original, {
    dropoutRate: 0.2,
    fixedOverhead: 0.2,
    minimumOverhead: 0.1,
    maximumOverhead: 2,
    safetyFactor: 1.5,
    symbolSize: 4,
    seed: 920,
  });
  assert.equal(result.algorithmName, 'CAAR_ADAPTIVE_REDUNDANCY');
  assert.equal(result.configuration.dropoutRate, 0.2);
  assert.equal(result.configuration.fixedBaselineOverhead, 0.2);
  assert.ok(result.configuration.selectedAdaptiveOverhead > result.configuration.fixedBaselineOverhead);
  assert.equal(typeof result.statistics.adaptiveRun.success, 'boolean');
  assert.equal(typeof result.statistics.fixedBaselineRun.success, 'boolean');
  if (result.success) assert.deepEqual(result.recoveredBuffer, original);
});
