const { createSeededRandom } = require('./simulation');

const MAX_FOUNTAIN_INPUT_BYTES = 10 * 1024 * 1024;
const MAX_FOUNTAIN_SYMBOL_SIZE_BYTES = 4096;
const MAX_UNRESOLVED_SYMBOL_INDICES = 128;
const MAX_RESIDUAL_SOURCE_VARIABLES = 256;
const MAX_RESIDUAL_EQUATIONS = 512;
const MAX_RESIDUAL_COEFFICIENT_ENTRIES = 32768;
const MAX_ELIMINATION_OPERATIONS = 16384;
const MAX_ELIMINATION_MEMORY_BYTES = 4 * 1024 * 1024;
const MAX_COEFFICIENT_XOR_TEMP_BYTES = MAX_RESIDUAL_SOURCE_VARIABLES * 8;
const ESTIMATED_ROW_OBJECT_BYTES = 128;

const FOUNTAIN_DECODER_LIMITS = Object.freeze({
  maximumInputBytes: MAX_FOUNTAIN_INPUT_BYTES,
  maximumSymbolSizeBytes: MAX_FOUNTAIN_SYMBOL_SIZE_BYTES,
  maximumResidualSourceVariables: MAX_RESIDUAL_SOURCE_VARIABLES,
  maximumResidualEquations: MAX_RESIDUAL_EQUATIONS,
  maximumResidualCoefficientEntries: MAX_RESIDUAL_COEFFICIENT_ENTRIES,
  maximumEliminationOperations: MAX_ELIMINATION_OPERATIONS,
  maximumEliminationMemoryBytes: MAX_ELIMINATION_MEMORY_BYTES,
});

function xorInto(target, source) {
  for (let index = 0; index < target.length; index += 1) target[index] ^= source[index];
  return target;
}

function isZeroBuffer(buffer) {
  for (const value of buffer) {
    if (value !== 0) return false;
  }
  return true;
}

function xorSortedIndices(left, right) {
  const result = new Uint16Array(left.length + right.length);
  let leftIndex = 0;
  let rightIndex = 0;
  let resultIndex = 0;

  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] < right[rightIndex]) {
      result[resultIndex] = left[leftIndex];
      leftIndex += 1;
      resultIndex += 1;
    } else if (right[rightIndex] < left[leftIndex]) {
      result[resultIndex] = right[rightIndex];
      rightIndex += 1;
      resultIndex += 1;
    } else {
      leftIndex += 1;
      rightIndex += 1;
    }
  }
  while (leftIndex < left.length) result[resultIndex++] = left[leftIndex++];
  while (rightIndex < right.length) result[resultIndex++] = right[rightIndex++];
  return result.slice(0, resultIndex);
}

function getUnresolvedSymbols(recovered, sourceSymbolCount) {
  const unresolvedSymbolIndices = [];
  let unresolvedSymbolCount = 0;
  for (let index = 0; index < sourceSymbolCount; index += 1) {
    if (recovered.has(index)) continue;
    unresolvedSymbolCount += 1;
    if (unresolvedSymbolIndices.length < MAX_UNRESOLVED_SYMBOL_INDICES) {
      unresolvedSymbolIndices.push(index);
    }
  }
  return {
    unresolvedSymbolCount,
    unresolvedSymbolIndices,
    unresolvedSymbolIndicesTruncated:
      unresolvedSymbolCount > MAX_UNRESOLVED_SYMBOL_INDICES,
  };
}

function buildDecodeResult({
  status,
  recovered,
  sourceSymbolCount,
  buffer = null,
  peelingCompleted = false,
  rank = null,
  residualVariableCount = null,
  residualEquationCount = null,
  eliminationOperationCount = 0,
  eliminationMemoryBytes = 0,
  coefficientEntryCount = null,
  firstExceededResourceLimit = null,
  eliminationAttempted = false,
}) {
  const unresolved = getUnresolvedSymbols(recovered, sourceSymbolCount);
  return {
    success: status === 'PEELING_RECOVERED' || status === 'ELIMINATION_RECOVERED',
    buffer,
    recoveredSymbolCount: recovered.size,
    ...unresolved,
    decoderStatus: status,
    peelingCompleted,
    rank,
    residualVariableCount,
    residualEquationCount,
    eliminationOperationCount,
    eliminationMemoryBytes,
    coefficientEntryCount,
    firstExceededResourceLimit,
    eliminationAttempted,
  };
}

function robustSolitonDistribution(sourceCount, parameters = {}) {
  if (!Number.isSafeInteger(sourceCount) || sourceCount < 1) {
    throw new RangeError('Fountain source symbol count must be a positive integer.');
  }
  const c = parameters.c ?? 0.1;
  const delta = parameters.delta ?? 0.05;
  if (!Number.isFinite(c) || c <= 0 || !Number.isFinite(delta) || delta <= 0 || delta >= 1) {
    throw new RangeError('Robust soliton parameters require c > 0 and 0 < delta < 1.');
  }
  if (sourceCount === 1) return [1];

  const r = c * Math.log(sourceCount / delta) * Math.sqrt(sourceCount);
  const pivot = Math.max(1, Math.min(sourceCount, Math.floor(sourceCount / r)));
  const weights = new Array(sourceCount).fill(0);
  weights[0] = 1 / sourceCount;
  for (let degree = 2; degree <= sourceCount; degree += 1) {
    weights[degree - 1] = 1 / (degree * (degree - 1));
  }
  for (let degree = 1; degree < pivot; degree += 1) {
    weights[degree - 1] += r / (degree * sourceCount);
  }
  if (r > delta && pivot <= sourceCount) {
    weights[pivot - 1] += (r * Math.log(r / delta)) / sourceCount;
  }

  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!Number.isFinite(total) || total <= 0) {
    throw new Error('Unable to normalize the robust soliton degree distribution.');
  }
  return weights.map((weight) => weight / total);
}

function sampleDegree(distribution, random) {
  const value = random();
  let cumulative = 0;
  for (let index = 0; index < distribution.length; index += 1) {
    cumulative += distribution[index];
    if (value < cumulative || index === distribution.length - 1) return index + 1;
  }
  return distribution.length;
}

function chooseSourceIndices(sourceCount, degree, random) {
  const indices = Array.from({ length: sourceCount }, (_, index) => index);
  for (let index = 0; index < degree; index += 1) {
    const selected = index + Math.floor(random() * (sourceCount - index));
    [indices[index], indices[selected]] = [indices[selected], indices[index]];
  }
  return indices.slice(0, degree).sort((left, right) => left - right);
}

function encodeLT(buffer, options = {}) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('Fountain encoder input must be a Buffer.');
  const symbolSize = options.symbolSize ?? 64;
  const overhead = options.overhead ?? 0.5;
  const seed = options.seed;
  if (!Number.isSafeInteger(symbolSize) ||
      symbolSize < 1 ||
      symbolSize > MAX_FOUNTAIN_SYMBOL_SIZE_BYTES) {
    throw new RangeError('Fountain symbol size must be an integer from 1 through 4096 bytes.');
  }
  if (!Number.isFinite(overhead) || overhead < 0 || overhead > 20) {
    throw new RangeError('Fountain overhead must be between 0 and 20.');
  }
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 2147483647) {
    throw new RangeError('Fountain seed must be an integer between 0 and 2147483647.');
  }

  const sourceSymbolCount = Math.ceil(buffer.length / symbolSize);
  const metadata = {
    originalByteLength: buffer.length,
    symbolSize,
    sourceSymbolCount,
    seed,
    overhead,
  };
  if (sourceSymbolCount === 0) return { metadata, symbols: [] };

  const source = Array.from({ length: sourceSymbolCount }, (_, index) => {
    const symbol = Buffer.alloc(symbolSize);
    buffer.copy(symbol, 0, index * symbolSize, Math.min(buffer.length, (index + 1) * symbolSize));
    return symbol;
  });
  const count = Math.max(sourceSymbolCount, Math.ceil(sourceSymbolCount * (1 + overhead)));
  const distribution = robustSolitonDistribution(sourceSymbolCount, options.distribution);
  const random = createSeededRandom(seed);
  const symbols = Array.from({ length: count }, (_, symbolIndex) => {
    const degree = sampleDegree(distribution, random);
    const sourceIndices = chooseSourceIndices(sourceSymbolCount, degree, random);
    const payload = Buffer.alloc(symbolSize);
    for (const sourceIndex of sourceIndices) xorInto(payload, source[sourceIndex]);
    return { symbolIndex, sourceIndices, payload };
  });

  return { metadata: { ...metadata, encodedSymbolCount: symbols.length }, symbols };
}

function decodeLT(availableSymbols, metadata) {
  if (!Array.isArray(availableSymbols)) {
    throw new TypeError('Fountain decoder input must be an array of available symbols.');
  }
  if (!metadata || !Number.isSafeInteger(metadata.originalByteLength) ||
      metadata.originalByteLength < 0 ||
      metadata.originalByteLength > MAX_FOUNTAIN_INPUT_BYTES ||
      !Number.isSafeInteger(metadata.symbolSize) ||
      metadata.symbolSize < 1 ||
      metadata.symbolSize > MAX_FOUNTAIN_SYMBOL_SIZE_BYTES ||
      !Number.isSafeInteger(metadata.sourceSymbolCount) || metadata.sourceSymbolCount < 0 ||
      metadata.sourceSymbolCount !== Math.ceil(metadata.originalByteLength / metadata.symbolSize)) {
    throw new RangeError('Fountain decoder metadata is inconsistent.');
  }
  if (metadata.sourceSymbolCount === 0) {
    if (availableSymbols.length !== 0) throw new Error('Unexpected fountain symbols for an empty payload.');
    return buildDecodeResult({
      status: 'PEELING_RECOVERED',
      recovered: new Map(),
      sourceSymbolCount: 0,
      buffer: Buffer.alloc(0),
      peelingCompleted: true,
    });
  }

  const seen = new Set();
  const equations = availableSymbols.map((symbol) => {
    if (!symbol || !Number.isSafeInteger(symbol.symbolIndex) || symbol.symbolIndex < 0 ||
        !Array.isArray(symbol.sourceIndices) || symbol.sourceIndices.length === 0 ||
        !Buffer.isBuffer(symbol.payload) || symbol.payload.length !== metadata.symbolSize) {
      throw new TypeError('Fountain equation contains invalid symbol metadata.');
    }
    if (seen.has(symbol.symbolIndex)) throw new Error('Fountain symbols contain duplicate indices.');
    seen.add(symbol.symbolIndex);
    const sourceIndices = [...symbol.sourceIndices];
    if (new Set(sourceIndices).size !== sourceIndices.length ||
        sourceIndices.some((index) => !Number.isSafeInteger(index) || index < 0 || index >= metadata.sourceSymbolCount)) {
      throw new RangeError('Fountain equation has invalid source symbol indices.');
    }
    return { sourceIndices: new Set(sourceIndices), payload: Buffer.from(symbol.payload) };
  });

  const recovered = new Map();
  let progress = true;
  let inconsistent = false;
  while (progress) {
    progress = false;
    for (const equation of equations) {
      for (const sourceIndex of [...equation.sourceIndices]) {
        const known = recovered.get(sourceIndex);
        if (known) {
          xorInto(equation.payload, known);
          equation.sourceIndices.delete(sourceIndex);
        }
      }
      if (equation.sourceIndices.size === 0) {
        if (!isZeroBuffer(equation.payload)) {
          inconsistent = true;
          break;
        }
        continue;
      }
      if (equation.sourceIndices.size !== 1) continue;

      const sourceIndex = equation.sourceIndices.values().next().value;
      const previous = recovered.get(sourceIndex);
      if (previous && !previous.equals(equation.payload)) {
        throw new Error('Fountain equations disagree on a recovered source symbol.');
      }
      if (!previous) {
        recovered.set(sourceIndex, Buffer.from(equation.payload));
        progress = true;
      }
      equation.payload.fill(0);
      equation.sourceIndices.clear();
    }
    if (inconsistent) break;
  }

  const unresolved = getUnresolvedSymbols(recovered, metadata.sourceSymbolCount);
  if (inconsistent) {
    return buildDecodeResult({
      status: 'INCONSISTENT_SYSTEM',
      recovered,
      sourceSymbolCount: metadata.sourceSymbolCount,
      peelingCompleted: false,
    });
  }

  if (unresolved.unresolvedSymbolCount === 0) {
    const buffer = Buffer.concat(
      Array.from({ length: metadata.sourceSymbolCount }, (_, index) => recovered.get(index)),
    ).subarray(0, metadata.originalByteLength);
    return buildDecodeResult({
      status: 'PEELING_RECOVERED',
      recovered,
      sourceSymbolCount: metadata.sourceSymbolCount,
      buffer,
      peelingCompleted: true,
    });
  }

  const resourceLimitResult = ({
    residualVariableCount = unresolved.unresolvedSymbolCount,
    residualEquationCount = null,
    eliminationOperationCount = 0,
    eliminationMemoryBytes = 0,
    coefficientEntryCount = null,
    firstExceededResourceLimit = null,
    eliminationAttempted = false,
  } = {}) => buildDecodeResult({
    status: 'RESOURCE_LIMIT_EXCEEDED',
    recovered,
    sourceSymbolCount: metadata.sourceSymbolCount,
    residualVariableCount,
    residualEquationCount,
    eliminationOperationCount,
    eliminationMemoryBytes,
    coefficientEntryCount,
    firstExceededResourceLimit,
    eliminationAttempted,
  });

  if (unresolved.unresolvedSymbolCount > MAX_RESIDUAL_SOURCE_VARIABLES) {
    return resourceLimitResult({
      firstExceededResourceLimit: 'MAX_RESIDUAL_SOURCE_VARIABLES',
      residualVariableCount: unresolved.unresolvedSymbolCount,
    });
  }

  const residualEquations = [];
  for (const equation of equations) {
    if (equation.sourceIndices.size === 0) {
      if (!isZeroBuffer(equation.payload)) {
        return buildDecodeResult({
          status: 'INCONSISTENT_SYSTEM',
          recovered,
          sourceSymbolCount: metadata.sourceSymbolCount,
          coefficientEntryCount: equation.sourceIndices.size,
          eliminationAttempted: true,
        });
      }
      continue;
    }
    residualEquations.push(equation);
  }
  if (residualEquations.length > MAX_RESIDUAL_EQUATIONS) {
    return resourceLimitResult({
      residualEquationCount: residualEquations.length,
      coefficientEntryCount: residualEquations.reduce(
        (total, equation) => total + equation.sourceIndices.size,
        0,
      ),
      firstExceededResourceLimit: 'MAX_RESIDUAL_EQUATIONS',
      eliminationAttempted: true,
    });
  }

  let coefficientEntries = residualEquations.reduce(
    (total, equation) => total + equation.sourceIndices.size,
    0,
  );
  if (coefficientEntries > MAX_RESIDUAL_COEFFICIENT_ENTRIES) {
    return resourceLimitResult({
      residualEquationCount: residualEquations.length,
      coefficientEntryCount: coefficientEntries,
      firstExceededResourceLimit: 'MAX_RESIDUAL_COEFFICIENT_ENTRIES',
      eliminationAttempted: true,
    });
  }

  const residualVariableIndices = [];
  for (let index = 0; index < metadata.sourceSymbolCount; index += 1) {
    if (!recovered.has(index)) residualVariableIndices.push(index);
  }
  const variablePositions = new Map(
    residualVariableIndices.map((sourceIndex, index) => [sourceIndex, index]),
  );
  const payloadBytes = residualEquations.length * metadata.symbolSize;
  const solutionBytes = residualVariableIndices.length * metadata.symbolSize;
  const rowObjectBytes = residualEquations.length * ESTIMATED_ROW_OBJECT_BYTES;
  const coefficientBytes = coefficientEntries * Uint16Array.BYTES_PER_ELEMENT;
  let eliminationMemoryBytes = payloadBytes + solutionBytes +
    rowObjectBytes + coefficientBytes + MAX_COEFFICIENT_XOR_TEMP_BYTES;
  if (eliminationMemoryBytes > MAX_ELIMINATION_MEMORY_BYTES) {
    return resourceLimitResult({
      residualEquationCount: residualEquations.length,
      eliminationMemoryBytes,
      coefficientEntryCount: coefficientEntries,
      firstExceededResourceLimit: 'MAX_ELIMINATION_MEMORY_BYTES',
      eliminationAttempted: true,
    });
  }

  const rows = residualEquations.map((equation) => {
    const indices = [...equation.sourceIndices]
      .map((sourceIndex) => variablePositions.get(sourceIndex))
      .sort((left, right) => left - right);
    return {
      coefficients: Uint16Array.from(indices),
      payload: Buffer.from(equation.payload),
    };
  });
  const pivotRows = new Map();
  let eliminationOperationCount = 0;

  for (const row of rows) {
    while (row.coefficients.length > 0) {
      const pivotColumn = row.coefficients[0];
      const pivot = pivotRows.get(pivotColumn);
      if (!pivot) {
        pivotRows.set(pivotColumn, row);
        break;
      }
      if (eliminationOperationCount >= MAX_ELIMINATION_OPERATIONS) {
        return resourceLimitResult({
          residualEquationCount: rows.length,
          eliminationOperationCount,
          eliminationMemoryBytes,
          coefficientEntryCount: coefficientEntries,
          firstExceededResourceLimit: 'MAX_ELIMINATION_OPERATIONS',
          eliminationAttempted: true,
        });
      }
      const coefficients = xorSortedIndices(row.coefficients, pivot.coefficients);
      const nextCoefficientEntries = coefficientEntries -
        row.coefficients.length + coefficients.length;
      const nextMemoryBytes = payloadBytes + solutionBytes + rowObjectBytes +
        nextCoefficientEntries * Uint16Array.BYTES_PER_ELEMENT +
        MAX_COEFFICIENT_XOR_TEMP_BYTES;
      if (nextCoefficientEntries > MAX_RESIDUAL_COEFFICIENT_ENTRIES ||
          nextMemoryBytes > MAX_ELIMINATION_MEMORY_BYTES) {
        return resourceLimitResult({
          residualEquationCount: rows.length,
          eliminationOperationCount,
          eliminationMemoryBytes,
          coefficientEntryCount: nextCoefficientEntries,
          firstExceededResourceLimit: nextCoefficientEntries > MAX_RESIDUAL_COEFFICIENT_ENTRIES
            ? 'MAX_RESIDUAL_COEFFICIENT_ENTRIES'
            : 'MAX_ELIMINATION_MEMORY_BYTES',
          eliminationAttempted: true,
        });
      }
      xorInto(row.payload, pivot.payload);
      row.coefficients = coefficients;
      coefficientEntries = nextCoefficientEntries;
      eliminationMemoryBytes = nextMemoryBytes;
      eliminationOperationCount += 1;
    }
    if (row.coefficients.length === 0 && !isZeroBuffer(row.payload)) {
      return buildDecodeResult({
        status: 'INCONSISTENT_SYSTEM',
        recovered,
        sourceSymbolCount: metadata.sourceSymbolCount,
        residualVariableCount: residualVariableIndices.length,
        residualEquationCount: rows.length,
        eliminationOperationCount,
        eliminationMemoryBytes,
        coefficientEntryCount: coefficientEntries,
        eliminationAttempted: true,
      });
    }
  }

  const rank = pivotRows.size;
  if (rank < residualVariableIndices.length) {
    return buildDecodeResult({
      status: 'RANK_DEFICIENT',
      recovered,
      sourceSymbolCount: metadata.sourceSymbolCount,
      rank,
      residualVariableCount: residualVariableIndices.length,
      residualEquationCount: rows.length,
      eliminationOperationCount,
      eliminationMemoryBytes,
      coefficientEntryCount: coefficientEntries,
      eliminationAttempted: true,
    });
  }

  const solvedSymbols = new Map();
  for (let column = residualVariableIndices.length - 1; column >= 0; column -= 1) {
    const row = pivotRows.get(column);
    if (!row) {
      return buildDecodeResult({
        status: 'UNRESOLVED',
        recovered,
        sourceSymbolCount: metadata.sourceSymbolCount,
        rank,
        residualVariableCount: residualVariableIndices.length,
        residualEquationCount: rows.length,
        eliminationOperationCount,
        eliminationMemoryBytes,
        coefficientEntryCount: coefficientEntries,
        eliminationAttempted: true,
      });
    }
    const symbol = Buffer.from(row.payload);
    for (let index = 1; index < row.coefficients.length; index += 1) {
      const solved = solvedSymbols.get(row.coefficients[index]);
      if (!solved) {
        return buildDecodeResult({
          status: 'UNRESOLVED',
          recovered,
          sourceSymbolCount: metadata.sourceSymbolCount,
          rank,
          residualVariableCount: residualVariableIndices.length,
          residualEquationCount: rows.length,
          eliminationOperationCount,
          eliminationMemoryBytes,
          coefficientEntryCount: coefficientEntries,
          eliminationAttempted: true,
        });
      }
      if (eliminationOperationCount >= MAX_ELIMINATION_OPERATIONS) {
        return resourceLimitResult({
          residualEquationCount: rows.length,
          eliminationOperationCount,
          eliminationMemoryBytes,
          coefficientEntryCount: coefficientEntries,
          firstExceededResourceLimit: 'MAX_ELIMINATION_OPERATIONS',
          eliminationAttempted: true,
        });
      }
      xorInto(symbol, solved);
      eliminationOperationCount += 1;
    }
    solvedSymbols.set(column, symbol);
  }

  for (const [column, sourceIndex] of residualVariableIndices.entries()) {
    recovered.set(sourceIndex, solvedSymbols.get(column));
  }
  const buffer = Buffer.concat(
    Array.from({ length: metadata.sourceSymbolCount }, (_, index) => recovered.get(index)),
  ).subarray(0, metadata.originalByteLength);
  return buildDecodeResult({
    status: 'ELIMINATION_RECOVERED',
    recovered,
    sourceSymbolCount: metadata.sourceSymbolCount,
    buffer,
    rank,
    residualVariableCount: residualVariableIndices.length,
    residualEquationCount: rows.length,
    eliminationOperationCount,
    eliminationMemoryBytes,
    coefficientEntryCount: coefficientEntries,
    eliminationAttempted: true,
  });
}

function simulateSymbolDropout(symbols, dropoutRate, seed) {
  if (!Array.isArray(symbols) || !Number.isFinite(dropoutRate) || dropoutRate < 0 || dropoutRate > 1 ||
      !Number.isSafeInteger(seed) || seed < 0 || seed > 2147483647) {
    throw new RangeError('Symbol dropout requires symbols, a probability from 0 to 1, and a valid seed.');
  }
  const random = createSeededRandom(seed);
  const available = [];
  for (const symbol of symbols) {
    if (random() >= dropoutRate) available.push(symbol);
  }
  return {
    availableSymbols: available,
    droppedSymbolCount: symbols.length - available.length,
  };
}

module.exports = {
  FOUNTAIN_DECODER_LIMITS,
  robustSolitonDistribution,
  encodeLT,
  decodeLT,
  simulateSymbolDropout,
};
