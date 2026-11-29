const test = require('node:test');
const assert = require('node:assert/strict');
const {
  robustSolitonDistribution,
  encodeLT,
  decodeLT,
  simulateSymbolDropout,
} = require('../src/research/fountain');

test('robust soliton distribution is normalized and handles a single source symbol', () => {
  for (const sourceCount of [1, 2, 8, 64]) {
    const distribution = robustSolitonDistribution(sourceCount);
    assert.equal(distribution.length, sourceCount);
    assert.ok(distribution.every((probability) => Number.isFinite(probability) && probability >= 0));
    assert.ok(Math.abs(distribution.reduce((total, probability) => total + probability, 0) - 1) < 1e-12);
  }
});

test('LT-like symbols round trip through the peeling decoder', () => {
  const original = Buffer.from(Array.from({ length: 391 }, (_, index) => (index * 71 + 13) & 0xff));
  const encoded = encodeLT(original, { symbolSize: 16, overhead: 2, seed: 201 });
  const decoded = decodeLT(encoded.symbols, encoded.metadata);
  assert.equal(decoded.success, true);
  assert.deepEqual(decoded.buffer, original);
  assert.equal(decoded.recoveredSymbolCount, encoded.metadata.sourceSymbolCount);
});

test('LT-like dropout recovery is reproducible and reports unrecoverable symbols', () => {
  const original = Buffer.from('Peeling decoder recovery with redundant symbols.');
  const encoded = encodeLT(original, { symbolSize: 4, overhead: 3, seed: 992 });
  const firstDropout = simulateSymbolDropout(encoded.symbols, 0.35, 44);
  const secondDropout = simulateSymbolDropout(encoded.symbols, 0.35, 44);
  assert.deepEqual(firstDropout, secondDropout);

  const decoded = decodeLT(firstDropout.availableSymbols, encoded.metadata);
  if (decoded.success) assert.deepEqual(decoded.buffer, original);
  else {
    assert.equal(decoded.buffer, null);
    assert.ok(decoded.unresolvedSymbolIndices.length > 0);
  }

  const noneAvailable = decodeLT([], encoded.metadata);
  assert.equal(noneAvailable.success, false);
  assert.equal(noneAvailable.buffer, null);
});

test('fountain codec handles empty payloads and validates parameters', () => {
  const empty = encodeLT(Buffer.alloc(0), { seed: 1 });
  assert.deepEqual(decodeLT(empty.symbols, empty.metadata).buffer, Buffer.alloc(0));
  assert.throws(() => encodeLT(Buffer.from('x'), { symbolSize: 0, seed: 1 }), /symbol size/i);
  assert.throws(() => encodeLT(Buffer.from('x'), { symbolSize: 1, overhead: 21, seed: 1 }), /overhead/i);
  assert.throws(() => encodeLT(Buffer.from('x'), { symbolSize: 1, seed: -1 }), /seed/i);
  assert.throws(() => decodeLT([{ symbolIndex: 0, sourceIndices: [99], payload: Buffer.alloc(1) }], {
    originalByteLength: 1,
    symbolSize: 1,
    sourceSymbolCount: 1,
  }), /source symbol indices/i);
});
