const { createSeededRandom } = require('./simulation');

function xorInto(target, source) {
  for (let index = 0; index < target.length; index += 1) target[index] ^= source[index];
  return target;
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
  if (!Number.isSafeInteger(symbolSize) || symbolSize < 1 || symbolSize > 4096) {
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
      !Number.isSafeInteger(metadata.symbolSize) || metadata.symbolSize < 1 ||
      !Number.isSafeInteger(metadata.sourceSymbolCount) || metadata.sourceSymbolCount < 0 ||
      metadata.sourceSymbolCount !== Math.ceil(metadata.originalByteLength / metadata.symbolSize)) {
    throw new RangeError('Fountain decoder metadata is inconsistent.');
  }
  if (metadata.sourceSymbolCount === 0) {
    if (availableSymbols.length !== 0) throw new Error('Unexpected fountain symbols for an empty payload.');
    return {
      success: true,
      buffer: Buffer.alloc(0),
      recoveredSymbolCount: 0,
      unresolvedSymbolIndices: [],
    };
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
      equation.sourceIndices.clear();
    }
  }

  const unresolvedSymbolIndices = [];
  for (let index = 0; index < metadata.sourceSymbolCount; index += 1) {
    if (!recovered.has(index)) unresolvedSymbolIndices.push(index);
  }
  if (unresolvedSymbolIndices.length > 0) {
    return {
      success: false,
      buffer: null,
      recoveredSymbolCount: recovered.size,
      unresolvedSymbolIndices,
    };
  }

  const buffer = Buffer.concat(
    Array.from({ length: metadata.sourceSymbolCount }, (_, index) => recovered.get(index)),
  ).subarray(0, metadata.originalByteLength);
  return {
    success: true,
    buffer,
    recoveredSymbolCount: recovered.size,
    unresolvedSymbolIndices,
  };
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
  robustSolitonDistribution,
  encodeLT,
  decodeLT,
  simulateSymbolDropout,
};
