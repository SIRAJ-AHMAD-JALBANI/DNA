const DEFAULT_CONSTRAINTS = Object.freeze({
  minGcPercent: 40,
  maxGcPercent: 60,
  maxHomopolymerLength: 3,
  maxSequenceLength: 4096,
  policy: 'REPORT',
});

function invalidConfiguration(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function normalizeConstraintConfig(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw invalidConfiguration('Constraint configuration must be an object.');
  }
  const config = { ...DEFAULT_CONSTRAINTS, ...input };
  if (!Number.isFinite(config.minGcPercent) ||
      !Number.isFinite(config.maxGcPercent) ||
      config.minGcPercent < 0 ||
      config.maxGcPercent > 100 ||
      config.minGcPercent > config.maxGcPercent) {
    throw invalidConfiguration('GC content limits must be valid percentages between 0 and 100, with minimum not exceeding maximum.');
  }
  if (!Number.isSafeInteger(config.maxHomopolymerLength) || config.maxHomopolymerLength < 1) {
    throw invalidConfiguration('Maximum homopolymer length must be a positive integer.');
  }
  if (!Number.isSafeInteger(config.maxSequenceLength) || config.maxSequenceLength < 1) {
    throw invalidConfiguration('Maximum sequence length must be a positive integer.');
  }
  if (!['REPORT', 'REJECT'].includes(config.policy)) {
    throw invalidConfiguration('Constraint policy must be REPORT or REJECT.');
  }
  return config;
}

function findHomopolymers(sequence, maximumLength) {
  const runs = [];
  let start = 0;
  while (start < sequence.length) {
    let end = start + 1;
    while (end < sequence.length && sequence[end] === sequence[start]) end += 1;
    const length = end - start;
    if (length > maximumLength) {
      runs.push({
        nucleotide: sequence[start],
        start,
        end: end - 1,
        length,
      });
    }
    start = end;
  }
  return runs;
}

function analyzeDNASequence(sequence, metadata = {}, inputConfig = {}) {
  const config = normalizeConstraintConfig(inputConfig);
  const issues = [];
  if (typeof sequence !== 'string') {
    return {
      isValid: false,
      gcPercent: null,
      homopolymerMax: 0,
      homopolymerRuns: [],
      issues: [{ code: 'INVALID_SEQUENCE', message: 'DNA sequence must be a string.' }],
    };
  }

  const invalidNucleotides = [...new Set(sequence.match(/[^ACGT]/g) || [])];
  if (invalidNucleotides.length > 0) {
    issues.push({
      code: 'INVALID_NUCLEOTIDE',
      message: `Sequence contains invalid nucleotide character(s): ${invalidNucleotides.join(', ')}.`,
      characters: invalidNucleotides,
    });
  }

  if (sequence.length > config.maxSequenceLength) {
    issues.push({
      code: 'SEQUENCE_TOO_LONG',
      message: `Sequence length ${sequence.length} exceeds maximum ${config.maxSequenceLength}.`,
    });
  }

  if (metadata.nucleotideLength !== undefined && metadata.nucleotideLength !== sequence.length) {
    issues.push({
      code: 'SEQUENCE_LENGTH_MISMATCH',
      message: 'Declared nucleotide length does not match the sequence.',
    });
  }
  if (metadata.chunkIndex !== undefined &&
      (!Number.isSafeInteger(metadata.chunkIndex) || metadata.chunkIndex < 0)) {
    issues.push({
      code: 'INVALID_SEQUENCE_METADATA',
      message: 'Chunk index must be a non-negative integer.',
    });
  }
  if (metadata.nucleotideOffset !== undefined &&
      (!Number.isSafeInteger(metadata.nucleotideOffset) || metadata.nucleotideOffset < 0)) {
    issues.push({
      code: 'INVALID_SEQUENCE_METADATA',
      message: 'Nucleotide offset must be a non-negative integer.',
    });
  }
  if (metadata.originalByteOffset !== undefined || metadata.originalByteLength !== undefined) {
    const byteStart = Math.floor(metadata.nucleotideOffset / 4);
    const byteEnd = Math.ceil((metadata.nucleotideOffset + sequence.length) / 4);
    if (!Number.isSafeInteger(metadata.originalByteOffset) ||
        !Number.isSafeInteger(metadata.originalByteLength) ||
        metadata.originalByteOffset !== byteStart ||
        metadata.originalByteLength !== byteEnd - byteStart) {
      issues.push({
        code: 'INVALID_SEQUENCE_METADATA',
        message: 'Byte range metadata is inconsistent with the nucleotide range.',
      });
    }
  }

  const gcCount = (sequence.match(/[GC]/g) || []).length;
  const gcPercent = sequence.length > 0 && invalidNucleotides.length === 0
    ? (gcCount / sequence.length) * 100
    : null;
  if (gcPercent !== null && (gcPercent < config.minGcPercent || gcPercent > config.maxGcPercent)) {
    issues.push({
      code: 'GC_CONTENT_OUT_OF_RANGE',
      message: `GC content ${gcPercent.toFixed(2)}% is outside ${config.minGcPercent}% to ${config.maxGcPercent}%.`,
      value: gcPercent,
      minimum: config.minGcPercent,
      maximum: config.maxGcPercent,
    });
  }

  const homopolymerRuns = findHomopolymers(sequence, config.maxHomopolymerLength);
  let longestRun = 0;
  for (let index = 0; index < sequence.length;) {
    let end = index + 1;
    while (end < sequence.length && sequence[end] === sequence[index]) end += 1;
    longestRun = Math.max(longestRun, end - index);
    index = end;
  }
  if (homopolymerRuns.length > 0) {
    issues.push({
      code: 'HOMOPOLYMER_TOO_LONG',
      message: `Found ${homopolymerRuns.length} homopolymer run(s) exceeding maximum length ${config.maxHomopolymerLength}.`,
    });
  }

  return {
    isValid: issues.length === 0,
    gcPercent,
    homopolymerMax: longestRun,
    homopolymerRuns,
    issues,
  };
}

function summarizeConstraintResults(results, config) {
  const sequenceCount = results.length;
  const compliantCount = results.filter((result) => result.isValid).length;
  const homopolymerCompliantCount = results.filter((result) =>
    !result.issues.some((issue) => issue.code === 'HOMOPOLYMER_TOO_LONG')).length;
  const gcApplicable = results.filter((result) => result.gcPercent !== null);
  const gcComplianceCount = gcApplicable.filter((result) =>
    result.gcPercent >= config.minGcPercent && result.gcPercent <= config.maxGcPercent).length;
  const maxGc = gcApplicable.length > 0 ? Math.max(...gcApplicable.map((result) => result.gcPercent)) : null;
  const minGc = gcApplicable.length > 0 ? Math.min(...gcApplicable.map((result) => result.gcPercent)) : null;
  const gcBuckets = new Map();
  for (const result of gcApplicable) {
    const lowerBound = Math.min(95, Math.floor(result.gcPercent / 5) * 5);
    const key = `${lowerBound}-${lowerBound + 5}`;
    gcBuckets.set(key, (gcBuckets.get(key) || 0) + 1);
  }

  return {
    sequenceCount,
    compliantSequenceCount: compliantCount,
    invalidSequenceCount: sequenceCount - compliantCount,
    compliancePercent: sequenceCount === 0 ? 100 : (compliantCount / sequenceCount) * 100,
    gcCompliancePercent: gcApplicable.length === 0 ? 100 : (gcComplianceCount / gcApplicable.length) * 100,
    homopolymerCompliancePercent: sequenceCount === 0
      ? 100
      : (homopolymerCompliantCount / sequenceCount) * 100,
    gcDistribution: [...gcBuckets.entries()]
      .sort((left, right) => Number(left[0].split('-')[0]) - Number(right[0].split('-')[0]))
      .map(([range, count]) => ({ range, count })),
    minGcPercentObserved: minGc,
    maxGcPercentObserved: maxGc,
    maxHomopolymerObserved: results.reduce((maximum, result) => Math.max(maximum, result.homopolymerMax), 0),
    configuration: config,
  };
}

module.exports = {
  DEFAULT_CONSTRAINTS,
  normalizeConstraintConfig,
  analyzeDNASequence,
  summarizeConstraintResults,
};
