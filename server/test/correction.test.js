const test = require('node:test');
const assert = require('node:assert/strict');
const {
  simulateCodewordSymbols,
  runReedSolomonExperiment,
  runFountainExperiment,
} = require('../src/research/correction');

const original = Buffer.from(Array.from({ length: 180 }, (_, index) => (index * 47 + 3) & 0xff));

test('nucleotide substitution channel changes bases while counting affected GF(256) symbols', () => {
  const result = simulateCodewordSymbols(Buffer.from([0]), {
    mode: 'NUCLEOTIDE_SUBSTITUTIONS',
    rate: 1,
    seed: 3,
  });
  assert.equal(result.originalSequence.length, 4);
  assert.equal(result.receivedSequence.length, 4);
  assert.equal(result.nucleotideErrorCount, 4);
  assert.equal(result.symbolErrorCount, 1);
  assert.notDeepEqual(result.received, Buffer.from([0]));
});

test('Reed-Solomon experiment verifies recovery after symbol errors', () => {
  const result = runReedSolomonExperiment(original, {
    parityLength: 16,
    mode: 'NUCLEOTIDE_SUBSTITUTIONS',
    rate: 0.008,
    seed: 293,
  });
  assert.equal(result.success, true);
  assert.equal(result.reasonCode, 'HASH_VERIFIED');
  assert.equal(result.verification.recoveredSha256, result.verification.originalSha256);
  assert.ok(result.statistics.symbolErrorCount > 0);
  assert.ok(result.statistics.correctedSymbolCount > 0);
});

test('Reed-Solomon experiment verifies recovery for known erasures', () => {
  const result = runReedSolomonExperiment(original, {
    parityLength: 16,
    mode: 'ERASURES',
    rate: 0.03,
    seed: 322,
  });
  assert.equal(result.success, true);
  assert.ok(result.statistics.erasureCount > 0);
  assert.equal(result.statistics.correctedSymbolCount, result.statistics.erasureCount);
});

test('Reed-Solomon experiment never reports unsupported recovery as successful', () => {
  const result = runReedSolomonExperiment(original, {
    parityLength: 4,
    mode: 'NUCLEOTIDE_SUBSTITUTIONS',
    rate: 0.4,
    seed: 992,
  });
  assert.equal(result.success, false);
  assert.equal(result.recoveredBuffer, null);
  assert.notEqual(result.reasonCode, 'HASH_VERIFIED');
});

test('fountain experiment reports reproducible loss and verifies peeling recovery', () => {
  const options = { symbolSize: 8, overhead: 4, dropoutRate: 0.25, seed: 1192 };
  const first = runFountainExperiment(original, options);
  const second = runFountainExperiment(original, options);
  assert.equal(first.success, true);
  assert.deepEqual(first.recoveredBuffer, original);
  assert.equal(first.statistics.droppedSymbolCount, second.statistics.droppedSymbolCount);
  assert.equal(first.statistics.recoveredSymbolCount, second.statistics.recoveredSymbolCount);
  assert.equal(first.statistics.decoderCompleted, true);
  assert.equal(first.statistics.peelingDecoderCompleted, true);
  assert.equal(first.statistics.decoderStatus, 'PEELING_RECOVERED');
  assert.ok(first.encodedByteLength > original.length);
});

test('empty payloads pass integrity verification with both algorithms', () => {
  const rs = runReedSolomonExperiment(Buffer.alloc(0), {
    parityLength: 8,
    mode: 'NUCLEOTIDE_SUBSTITUTIONS',
    rate: 0,
    seed: 1,
  });
  const fountain = runFountainExperiment(Buffer.alloc(0), {
    symbolSize: 8,
    overhead: 1,
    dropoutRate: 0,
    seed: 1,
  });
  assert.equal(rs.success, true);
  assert.equal(fountain.success, true);
});
