const ERROR_TYPES = Object.freeze([
  'SUBSTITUTION',
  'INSERTION',
  'DELETION',
  'DROPOUT',
]);

const RATE_FIELDS = Object.freeze({
  SUBSTITUTION: 'substitutionRate',
  INSERTION: 'insertionRate',
  DELETION: 'deletionRate',
  DROPOUT: 'dropoutRate',
});

const NUCLEOTIDES = 'ACGT';

function invalidConfiguration(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function normalizeSimulationConfig(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw invalidConfiguration('Simulation configuration must be an object.');
  }
  if (!Array.isArray(input.errorTypes) ||
      input.errorTypes.length === 0 ||
      input.errorTypes.some((type) => !ERROR_TYPES.includes(type)) ||
      new Set(input.errorTypes).size !== input.errorTypes.length) {
    throw invalidConfiguration('Select one or more unique supported error types.');
  }
  if (!Number.isSafeInteger(input.seed) || input.seed < 0 || input.seed > 2147483647) {
    throw invalidConfiguration('Seed must be an integer between 0 and 2147483647.');
  }

  const rates = {};
  for (const [type, field] of Object.entries(RATE_FIELDS)) {
    const value = input[field] ?? 0;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
      throw invalidConfiguration(`${field} must be a probability between 0 and 1.`);
    }
    if (!input.errorTypes.includes(type) && value !== 0) {
      throw invalidConfiguration(`${field} must be zero unless ${type} is selected.`);
    }
    rates[type] = value;
  }

  return {
    errorTypes: [...input.errorTypes],
    seed: input.seed,
    rates,
  };
}

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function chooseDifferentNucleotide(nucleotide, random) {
  const alternatives = NUCLEOTIDES.replace(nucleotide, '');
  return alternatives[Math.floor(random() * alternatives.length)];
}

function simulateSequence(sequence, config, random) {
  if (typeof sequence !== 'string' || /[^ACGT]/.test(sequence)) {
    throw new TypeError('Simulation input must contain only A, C, G, and T.');
  }

  const counts = { substitutionCount: 0, insertionCount: 0, deletionCount: 0 };
  if (config.errorTypes.includes('DROPOUT') && random() < config.rates.DROPOUT) {
    return { corruptedSequence: '', isDropped: true, ...counts };
  }

  const output = [];
  for (const original of sequence) {
    if (config.errorTypes.includes('DELETION') && random() < config.rates.DELETION) {
      counts.deletionCount += 1;
      continue;
    }

    let nucleotide = original;
    if (config.errorTypes.includes('SUBSTITUTION') && random() < config.rates.SUBSTITUTION) {
      nucleotide = chooseDifferentNucleotide(original, random);
      counts.substitutionCount += 1;
    }
    output.push(nucleotide);

    if (config.errorTypes.includes('INSERTION') && random() < config.rates.INSERTION) {
      output.push(NUCLEOTIDES[Math.floor(random() * NUCLEOTIDES.length)]);
      counts.insertionCount += 1;
    }
  }

  return {
    corruptedSequence: output.join(''),
    isDropped: false,
    ...counts,
  };
}

function simulateErrors(chunks, inputConfig) {
  const config = normalizeSimulationConfig(inputConfig);
  const random = createSeededRandom(config.seed);
  const statistics = {
    chunkCount: chunks.length,
    inputNucleotideCount: 0,
    outputNucleotideCount: 0,
    substitutionCount: 0,
    insertionCount: 0,
    deletionCount: 0,
    droppedStrandCount: 0,
  };

  const results = chunks.map((chunk, index) => {
    const simulated = simulateSequence(chunk.sequence, config, random);
    const inputNucleotideCount = chunk.sequence.length;
    const outputNucleotideCount = simulated.corruptedSequence.length;
    statistics.inputNucleotideCount += inputNucleotideCount;
    statistics.outputNucleotideCount += outputNucleotideCount;
    statistics.substitutionCount += simulated.substitutionCount;
    statistics.insertionCount += simulated.insertionCount;
    statistics.deletionCount += simulated.deletionCount;
    if (simulated.isDropped) statistics.droppedStrandCount += 1;

    return {
      chunkIndex: chunk.chunkIndex ?? index,
      originalSequence: chunk.sequence,
      inputNucleotideCount,
      outputNucleotideCount,
      ...simulated,
    };
  });

  return { config, statistics, chunks: results };
}

module.exports = {
  ERROR_TYPES,
  normalizeSimulationConfig,
  createSeededRandom,
  simulateErrors,
};
