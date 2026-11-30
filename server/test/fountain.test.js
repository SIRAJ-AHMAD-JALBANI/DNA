const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  FOUNTAIN_DECODER_LIMITS,
  robustSolitonDistribution,
  encodeLT,
  decodeLT,
  simulateSymbolDropout,
} = require('../src/research/fountain');
const { calculateSha256, verifyRecovery } = require('../src/research/integrity');
const { runCaarComparison, runFountainExperiment } = require('../src/research/correction');
const { createSeededRandom } = require('../src/research/simulation');

const diagnosticFixture = fs.readFileSync(
  path.join(__dirname, 'fixtures/caar-diagnostic-1k.txt'),
);
const expectedDiagnosticSha256 = '4f61afc859e4c2fc03b0ec2343635e23923907fee82ab643277e8d0f2381a800';

function buildEquation(source, sourceIndices, symbolIndex) {
  const payload = Buffer.alloc(1);
  for (const sourceIndex of sourceIndices) payload[0] ^= source[sourceIndex];
  return { symbolIndex, sourceIndices, payload };
}

function buildEquations(source, rows) {
  return rows.map((sourceIndices, symbolIndex) =>
    buildEquation(source, sourceIndices, symbolIndex));
}

function deterministicBuffer(length) {
  return Buffer.from(Array.from(
    { length },
    (_, index) => (index * 73 + Math.floor(index / 7) * 19 + 11) & 0xff,
  ));
}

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
  assert.equal(decoded.decoderStatus, 'PEELING_RECOVERED');
  assert.equal(decoded.peelingCompleted, true);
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
  assert.ok(['RANK_DEFICIENT', 'RESOURCE_LIMIT_EXCEEDED'].includes(noneAvailable.decoderStatus));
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

test('bounded elimination recovers a full-rank system stalled by peeling', () => {
  const original = Buffer.from([0x19, 0xa2, 0x7d]);
  const equations = buildEquations(original, [[0, 1], [1, 2], [0, 1, 2]]);
  const decoded = decodeLT(equations, {
    originalByteLength: original.length,
    symbolSize: 1,
    sourceSymbolCount: original.length,
  });

  assert.equal(decoded.success, true);
  assert.equal(decoded.decoderStatus, 'ELIMINATION_RECOVERED');
  assert.equal(decoded.peelingCompleted, false);
  assert.equal(decoded.rank, original.length);
  assert.deepEqual(decoded.buffer, original);
});

test('elimination distinguishes rank deficiency, consistent duplicates, and inconsistent payloads', () => {
  const original = Buffer.from([0x31, 0x72, 0xb4]);
  const deficient = decodeLT(
    buildEquations(original, [[0, 1], [1, 2], [0, 1]]),
    {
      originalByteLength: original.length,
      symbolSize: 1,
      sourceSymbolCount: original.length,
    },
  );
  assert.equal(deficient.success, false);
  assert.equal(deficient.decoderStatus, 'RANK_DEFICIENT');
  assert.equal(deficient.rank, 2);
  assert.equal(deficient.residualVariableCount, 3);
  assert.equal(deficient.buffer, null);

  const duplicate = decodeLT(
    buildEquations(original, [[0, 1], [0, 1]]),
    { originalByteLength: 2, symbolSize: 1, sourceSymbolCount: 2 },
  );
  assert.equal(duplicate.decoderStatus, 'RANK_DEFICIENT');
  assert.equal(duplicate.rank, 1);

  const inconsistentEquations = buildEquations(original, [[0, 1], [0, 1]]);
  inconsistentEquations[1].payload[0] ^= 0x01;
  const inconsistent = decodeLT(inconsistentEquations, {
    originalByteLength: original.length,
    symbolSize: 1,
    sourceSymbolCount: original.length,
  });
  assert.equal(inconsistent.success, false);
  assert.equal(inconsistent.decoderStatus, 'INCONSISTENT_SYSTEM');
  assert.equal(inconsistent.buffer, null);
});

test('hybrid decoding enforces residual variable, equation, and coefficient limits', () => {
  const variableCount = FOUNTAIN_DECODER_LIMITS.maximumResidualSourceVariables + 1;
  const source = deterministicBuffer(variableCount);
  const cycle = Array.from({ length: variableCount }, (_, index) => [
    index,
    (index + 1) % variableCount,
  ]);
  const overVariableLimit = decodeLT(buildEquations(source, cycle), {
    originalByteLength: source.length,
    symbolSize: 1,
    sourceSymbolCount: source.length,
  });
  assert.equal(overVariableLimit.decoderStatus, 'RESOURCE_LIMIT_EXCEEDED');
  assert.equal(overVariableLimit.rank, null);
  assert.equal(overVariableLimit.residualVariableCount, variableCount);
  assert.equal(overVariableLimit.firstExceededResourceLimit, 'MAX_RESIDUAL_SOURCE_VARIABLES');
  assert.equal(overVariableLimit.eliminationAttempted, false);
  assert.equal(overVariableLimit.coefficientEntryCount, null);

  const twoSymbols = Buffer.from([0x11, 0x42]);
  const tooManyEquations = Array.from({ length: 513 }, (_, symbolIndex) =>
    buildEquation(twoSymbols, [0, 1], symbolIndex));
  const overEquationLimit = decodeLT(tooManyEquations, {
    originalByteLength: twoSymbols.length,
    symbolSize: 1,
    sourceSymbolCount: twoSymbols.length,
  });
  assert.equal(overEquationLimit.decoderStatus, 'RESOURCE_LIMIT_EXCEEDED');
  assert.equal(overEquationLimit.residualEquationCount, 513);
  assert.equal(overEquationLimit.firstExceededResourceLimit, 'MAX_RESIDUAL_EQUATIONS');
  assert.equal(overEquationLimit.eliminationAttempted, true);
  assert.equal(overEquationLimit.coefficientEntryCount, 1026);

  const denseSource = deterministicBuffer(FOUNTAIN_DECODER_LIMITS.maximumResidualSourceVariables);
  const denseIndices = Array.from(
    { length: denseSource.length },
    (_, index) => index,
  );
  const overCoefficientLimit = decodeLT(
    Array.from({ length: 129 }, (_, symbolIndex) =>
      buildEquation(denseSource, denseIndices, symbolIndex)),
    {
      originalByteLength: denseSource.length,
      symbolSize: 1,
      sourceSymbolCount: denseSource.length,
    },
  );
  assert.equal(overCoefficientLimit.decoderStatus, 'RESOURCE_LIMIT_EXCEEDED');
  assert.equal(overCoefficientLimit.rank, null);
  assert.equal(overCoefficientLimit.firstExceededResourceLimit, 'MAX_RESIDUAL_COEFFICIENT_ENTRIES');
  assert.equal(overCoefficientLimit.eliminationAttempted, true);

  const operationSource = deterministicBuffer(256);
  const random = createSeededRandom(16);
  const operationRows = Array.from({ length: 256 }, (_, symbolIndex) => {
    const allIndices = Array.from({ length: 256 }, (_, index) => index);
    for (let index = 0; index < 100; index += 1) {
      const selected = index + Math.floor(random() * (256 - index));
      [allIndices[index], allIndices[selected]] = [allIndices[selected], allIndices[index]];
    }
    return allIndices.slice(0, 100).sort((left, right) => left - right);
  });
  const operationLimited = decodeLT(
    buildEquations(operationSource, operationRows),
    {
      originalByteLength: operationSource.length,
      symbolSize: 1,
      sourceSymbolCount: operationSource.length,
    },
  );
  assert.equal(operationLimited.decoderStatus, 'RESOURCE_LIMIT_EXCEEDED');
  assert.equal(
    operationLimited.eliminationOperationCount,
    FOUNTAIN_DECODER_LIMITS.maximumEliminationOperations,
  );
  assert.equal(operationLimited.rank, null);
  assert.equal(operationLimited.firstExceededResourceLimit, 'MAX_ELIMINATION_OPERATIONS');
  assert.equal(operationLimited.eliminationAttempted, true);
});

test('decoder indices are safely truncated while the unresolved count remains exact', () => {
  const sourceCount = 300;
  const decoded = decodeLT([], {
    originalByteLength: sourceCount,
    symbolSize: 1,
    sourceSymbolCount: sourceCount,
  });

  assert.equal(decoded.decoderStatus, 'RESOURCE_LIMIT_EXCEEDED');
  assert.equal(decoded.unresolvedSymbolCount, sourceCount);
  assert.ok(decoded.unresolvedSymbolIndices.length <= 128);
  assert.equal(decoded.unresolvedSymbolIndicesTruncated, true);
});

test('ten saved CAAR seeds decode with payload-aware elimination and preserve hash verification', () => {
  assert.equal(calculateSha256(diagnosticFixture), expectedDiagnosticSha256);
  const seeds = [
    [586937119, 2125187061],
    [706357420, 216711797],
    [1165934558, 1245663354],
    [115548780, 1544596725],
    [1402892958, 1529939203],
    [262895267, 240840719],
    [412192788, 713871177],
    [477605855, 1063866489],
    [889695872, 1420549721],
    [1858811131, 1043442532],
  ];
  let adaptiveEliminationCount = 0;
  let adaptiveRankDeficientCount = 0;

  for (const [seed, channelSeed] of seeds) {
    const result = runCaarComparison(diagnosticFixture, {
      dropoutRate: 0,
      fixedOverhead: 1.5,
      minimumOverhead: 0.1,
      maximumOverhead: 5,
      safetyFactor: 1.5,
      symbolSize: 64,
      seed,
      channelSeed,
    });
    const adaptive = result.statistics.adaptiveRun;
    const fixed = result.statistics.fixedBaselineRun;

    assert.ok(['ELIMINATION_RECOVERED', 'RANK_DEFICIENT'].includes(adaptive.decoderStatus));
    if (adaptive.decoderStatus === 'ELIMINATION_RECOVERED') {
      adaptiveEliminationCount += 1;
      assert.equal(adaptive.success, true);
      assert.equal(adaptive.recoveredSha256, expectedDiagnosticSha256);
      assert.equal(
        adaptive.decoderDiagnostics.decoderRank,
        adaptive.decoderDiagnostics.residualVariableCount,
      );
    } else {
      adaptiveRankDeficientCount += 1;
      assert.equal(adaptive.success, false);
      assert.ok(adaptive.decoderDiagnostics.decoderRank < 18);
    }

    assert.equal(fixed.success, true);
    assert.equal(fixed.recoveredSha256, expectedDiagnosticSha256);
    assert.ok(['PEELING_RECOVERED', 'ELIMINATION_RECOVERED'].includes(fixed.decoderStatus));
  }

  assert.ok(adaptiveEliminationCount > 0);
  assert.ok(adaptiveRankDeficientCount > 0);
});

test('previous zero-dropout Fountain failures recover with their original fixtures and seeds', () => {
  const cases = [
    {
      fixture: 'fountain-track-b-txt-1k.txt',
      sha256: '9a6993fbea0bd826b701eaf4e84e03b98e74624ed6945a8584e35c9da0ec7f49',
      seeds: [[391765338, 1675325101], [817129382, 795076589]],
    },
    {
      fixture: 'fountain-track-b-csv-1k.csv',
      sha256: 'aa721f0261a44c227c0d2b91c9b0502e653b501bb5704e4a4cc32ffab0945ddb',
      seeds: [
        [602048177, 1639797422],
        [1193882518, 1034441498],
        [882463035, 1745178692],
        [31537264, 393113839],
      ],
    },
  ];

  for (const { fixture, sha256, seeds } of cases) {
    const original = fs.readFileSync(path.join(__dirname, 'fixtures', fixture));
    assert.equal(calculateSha256(original), sha256);

    for (const [seed, channelSeed] of seeds) {
      const result = runFountainExperiment(original, {
        symbolSize: 64,
        overhead: 1.5,
        dropoutRate: 0,
        seed,
        channelSeed,
      });
      assert.equal(result.statistics.droppedSymbolCount, 0);
      assert.equal(result.success, true, `${fixture} seed ${seed}`);
      assert.equal(result.reasonCode, 'HASH_VERIFIED');
      assert.equal(result.verification.recoveredSha256, sha256);
      assert.ok(['PEELING_RECOVERED', 'ELIMINATION_RECOVERED'].includes(
        result.statistics.decoderStatus,
      ));
    }
  }
});

test('hybrid Fountain trials remain bounded and verifiable for 1, 10, and 100 KiB inputs', () => {
  for (const [sizeIndex, length] of [1024, 10 * 1024, 100 * 1024].entries()) {
    for (const [rateIndex, dropoutRate] of [0, 0.1].entries()) {
      const original = deterministicBuffer(length);
      const result = runFountainExperiment(original, {
        symbolSize: 64,
        overhead: 2.5,
        dropoutRate,
        seed: 7301 + sizeIndex * 17 + rateIndex,
        channelSeed: 9913 + sizeIndex * 19 + rateIndex,
      });
      assert.equal(result.statistics.sourceSymbolCount, Math.ceil(length / 64));
      assert.equal(result.statistics.availableSymbolCount +
        result.statistics.droppedSymbolCount, result.statistics.encodedSymbolCount);
      if (result.success) {
        assert.equal(result.reasonCode, 'HASH_VERIFIED');
        assert.equal(result.verification.recoveredSha256, calculateSha256(original));
      } else {
        assert.ok([
          'RANK_DEFICIENT',
          'RESOURCE_LIMIT_EXCEEDED',
          'INCONSISTENT_SYSTEM',
          'UNRESOLVED',
        ].includes(result.reasonCode));
        assert.equal(result.recoveredBuffer, null);
      }
    }
  }
});

test('a uniquely reconstructed payload is rejected when its expected file hash differs', () => {
  const expected = Buffer.from([1, 2, 3]);
  const encodedFromDifferentSource = Buffer.from([4, 5, 6]);
  const decoded = decodeLT(
    buildEquations(encodedFromDifferentSource, [[0, 1], [1, 2], [0, 1, 2]]),
    {
      originalByteLength: encodedFromDifferentSource.length,
      symbolSize: 1,
      sourceSymbolCount: encodedFromDifferentSource.length,
    },
  );
  const verification = verifyRecovery(expected, decoded.buffer);

  assert.equal(decoded.decoderStatus, 'ELIMINATION_RECOVERED');
  assert.equal(verification.success, false);
  assert.notEqual(verification.originalSha256, verification.recoveredSha256);
});
