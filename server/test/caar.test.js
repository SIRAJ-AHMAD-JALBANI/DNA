const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeCaarCalibrationMode,
  selectAdaptiveRedundancy,
  selectDecoderAwareRedundancy,
} = require('../src/research/caar');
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

test('decoder-aware CAAR retains the current candidate for small and medium payloads', () => {
  for (const [fileSize, symbolSize] of [[1070, 64], [10290, 64]]) {
    for (const dropoutRate of [0, 0.05, 0.20, 0.50]) {
      const result = selectDecoderAwareRedundancy({
        fileSize,
        symbolSize,
        dropoutRate,
        fixedOverhead: 1.5,
        minimumOverhead: 0.1,
        maximumOverhead: 5,
        safetyFactor: 1.5,
        calibrationMode: 'DECODER_AWARE',
      });
      assert.equal(result.mode, 'DECODER_AWARE');
      assert.equal(result.noFeasibleConfiguration, false);
      assert.equal(result.selectedCandidate, 'CURRENT');
      assert.ok(result.selectedOverhead >= 0.1);
      assert.ok(result.candidates.every((candidate) => candidate.decoderMeasured === false));
    }
  }
});

test('decoder-aware CAAR uses fixed redundancy as a conservative fallback for large payloads', () => {
  for (const dropoutRate of [0, 0.05, 0.20]) {
    const result = selectDecoderAwareRedundancy({
      fileSize: 102486,
      symbolSize: 64,
      dropoutRate,
      fixedOverhead: 1.5,
      minimumOverhead: 0.1,
      maximumOverhead: 5,
      safetyFactor: 1.5,
      calibrationMode: 'DECODER_AWARE',
    });
    assert.equal(result.sourceSymbolCount, 1602);
    assert.equal(result.selectedCandidate, 'FIXED_FALLBACK');
    assert.equal(result.fixedFallbackSelected, true);
    assert.equal(result.selectedOverhead, 1.5);
  }
});

test('decoder-aware CAAR reports no feasible configuration and rejects malformed modes', () => {
  const impossible = selectDecoderAwareRedundancy({
    fileSize: 1024,
    symbolSize: 64,
    dropoutRate: 1,
    fixedOverhead: 1.5,
    minimumOverhead: 0.1,
    maximumOverhead: 5,
    safetyFactor: 1.5,
    calibrationMode: 'DECODER_AWARE',
  });
  assert.equal(impossible.noFeasibleConfiguration, true);
  assert.equal(impossible.selectedCandidate, 'NONE');
  assert.equal(impossible.selectedOverhead, null);
  assert.throws(() => normalizeCaarCalibrationMode('ADAPTIVE'), /CURRENT or DECODER_AWARE/);
  assert.equal(normalizeCaarCalibrationMode(undefined), 'CURRENT');
});

test('decoder-aware CAAR selection is deterministic', () => {
  const input = {
    fileSize: 102486,
    symbolSize: 64,
    dropoutRate: 0.50,
    fixedOverhead: 1.5,
    minimumOverhead: 0.1,
    maximumOverhead: 5,
    safetyFactor: 1.5,
    calibrationMode: 'DECODER_AWARE',
  };
  assert.deepEqual(
    selectDecoderAwareRedundancy(input),
    selectDecoderAwareRedundancy(input),
  );
});

test('CURRENT mode preserves the existing selected overhead and DECODER_AWARE is opt-in', () => {
  const original = Buffer.alloc(300, 0x5a);
  const current = runCaarComparison(original, {
    dropoutRate: 0,
    fixedOverhead: 1.5,
    minimumOverhead: 0.1,
    maximumOverhead: 5,
    safetyFactor: 1.5,
    symbolSize: 1,
    seed: 920,
  });
  assert.equal(current.configuration.caarCalibrationMode, 'CURRENT');
  assert.equal(current.configuration.selectedAdaptiveOverhead, 0.1);

  const decoderAware = runCaarComparison(original, {
    dropoutRate: 0,
    fixedOverhead: 1.5,
    minimumOverhead: 0.1,
    maximumOverhead: 5,
    safetyFactor: 1.5,
    symbolSize: 1,
    seed: 920,
    caarCalibrationMode: 'DECODER_AWARE',
  });
  assert.equal(decoderAware.configuration.caarCalibrationMode, 'DECODER_AWARE');
  assert.equal(decoderAware.configuration.selectedAdaptiveOverhead, 1.5);
  assert.equal(
    decoderAware.configuration.caarCalibration.selectedCandidate,
    'FIXED_FALLBACK',
  );
});
