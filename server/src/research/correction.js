const { createSeededRandom } = require('./simulation');
const {
  encodeBuffer,
  correctCodeword,
} = require('./reedSolomon');
const {
  encodeLT,
  decodeLT,
  simulateSymbolDropout,
} = require('./fountain');
const { verifyRecovery } = require('./integrity');
const {
  normalizeCaarCalibrationMode,
  selectAdaptiveRedundancy,
  selectDecoderAwareRedundancy,
} = require('./caar');
const { mapping, reverseMapping } = require('./dna');

const MAX_PERSISTED_UNRESOLVED_SYMBOL_INDICES = 128;

function elapsedMs(startedAt) {
  return Number(process.hrtime.bigint() - startedAt) / 1e6;
}

function countBits(value) {
  let count = 0;
  for (let bit = value; bit !== 0; bit &= bit - 1) count += 1;
  return count;
}

function bufferToDNA(buffer) {
  const sequence = new Array(buffer.length * 4);
  let outputIndex = 0;
  for (const value of buffer) {
    for (const shift of [6, 4, 2, 0]) {
      sequence[outputIndex] = mapping[((value >> shift) & 3).toString(2).padStart(2, '0')];
      outputIndex += 1;
    }
  }
  return sequence.join('');
}

function dnaToBuffer(sequence) {
  if (typeof sequence !== 'string' || sequence.length % 4 !== 0 || /[^ACGT]/.test(sequence)) {
    throw new Error('DNA sequence cannot be decoded into complete GF(256) symbols.');
  }
  const output = Buffer.alloc(sequence.length / 4);
  for (let byteIndex = 0; byteIndex < output.length; byteIndex += 1) {
    let value = 0;
    for (let nucleotideIndex = 0; nucleotideIndex < 4; nucleotideIndex += 1) {
      const nucleotide = sequence[byteIndex * 4 + nucleotideIndex];
      value = (value << 2) | Number.parseInt(reverseMapping[nucleotide], 2);
    }
    output[byteIndex] = value;
  }
  return output;
}

function buildFountainDecoderDiagnostics(statistics) {
  const unresolvedIndices = statistics.unresolvedSymbolIndices ?? [];
  return {
    sourceSymbolCount: statistics.sourceSymbolCount ?? null,
    encodedSymbolCount: statistics.encodedSymbolCount ?? null,
    receivedSymbolCount: statistics.availableSymbolCount ?? null,
    recoveredSourceSymbolCount: statistics.recoveredSymbolCount ?? null,
    unresolvedSourceSymbolCount: statistics.unresolvedSymbolCount ?? unresolvedIndices.length,
    unresolvedSourceSymbolIndices: unresolvedIndices.slice(0, MAX_PERSISTED_UNRESOLVED_SYMBOL_INDICES),
    unresolvedSourceSymbolIndicesTruncated:
      statistics.unresolvedSymbolIndicesTruncated ??
      unresolvedIndices.length > MAX_PERSISTED_UNRESOLVED_SYMBOL_INDICES,
    decoderStatus: statistics.decoderStatus ?? null,
    decoderRank: statistics.decoderRank ?? null,
    residualVariableCount: statistics.residualVariableCount ?? null,
    residualEquationCount: statistics.residualEquationCount ?? null,
    eliminationOperationCount: statistics.eliminationOperationCount ?? null,
    eliminationMemoryBytes: statistics.eliminationMemoryBytes ?? null,
    coefficientEntryCount: statistics.coefficientEntryCount ?? null,
    firstExceededResourceLimit: statistics.firstExceededResourceLimit ?? null,
    eliminationAttempted: statistics.eliminationAttempted ?? null,
    decoderCompleted: statistics.decoderCompleted ?? null,
    peelingDecoderCompleted: statistics.peelingDecoderCompleted ?? null,
  };
}

function reportEncodedSequences(values, toSequence, label, options) {
  if (typeof options.onEncodedSequence === 'function') {
    values.forEach((value, index) =>
      options.onEncodedSequence(toSequence(value), index, label));
  } else if (typeof options.onEncodedSequences === 'function') {
    options.onEncodedSequences(values.map(toSequence), label);
  }
}

function simulateCodewordSymbols(codeword, options) {
  const { mode, rate, seed } = options;
  const includeSequenceDetails = options.includeSequenceDetails !== false;
  if (!Buffer.isBuffer(codeword)) throw new TypeError('Channel input must be a codeword Buffer.');
  if (!['NUCLEOTIDE_SUBSTITUTIONS', 'ERASURES'].includes(mode) ||
      !Number.isFinite(rate) || rate < 0 || rate > 1 ||
      !Number.isSafeInteger(seed) || seed < 0 || seed > 2147483647) {
    throw new RangeError('Symbol channel configuration is invalid.');
  }

  const random = createSeededRandom(seed);
  const mappedSequence = bufferToDNA(codeword);
  const sequence = mappedSequence.split('');
  const erasurePositions = [];
  let symbolErrorCount = 0;
  let bitErrorCount = 0;
  let nucleotideErrorCount = 0;
  if (mode === 'ERASURES') {
    for (let symbolIndex = 0; symbolIndex < codeword.length; symbolIndex += 1) {
      if (random() >= rate) continue;
      erasurePositions.push(symbolIndex);
      const difference = 1 + Math.floor(random() * 255);
      const originalByte = codeword[symbolIndex];
      const damagedByte = originalByte ^ difference;
      for (let nucleotideIndex = 0; nucleotideIndex < 4; nucleotideIndex += 1) {
        const offset = symbolIndex * 4 + nucleotideIndex;
        const shift = 6 - nucleotideIndex * 2;
        if (((originalByte >> shift) & 3) !== ((damagedByte >> shift) & 3)) {
          nucleotideErrorCount += 1;
          bitErrorCount += countBits(((originalByte >> shift) ^ (damagedByte >> shift)) & 3);
        }
        sequence[offset] = mapping[((damagedByte >> shift) & 3).toString(2).padStart(2, '0')];
      }
    }
  } else {
    const changedSymbols = new Set();
    for (let nucleotideIndex = 0; nucleotideIndex < sequence.length; nucleotideIndex += 1) {
      if (random() >= rate) continue;
      const currentBase = sequence[nucleotideIndex];
      const alternatives = 'ACGT'.replace(currentBase, '');
      const nextBase = alternatives[Math.floor(random() * alternatives.length)];
      const originalPair = Number.parseInt(reverseMapping[currentBase], 2);
      const changedPair = Number.parseInt(reverseMapping[nextBase], 2);
      sequence[nucleotideIndex] = nextBase;
      bitErrorCount += countBits(originalPair ^ changedPair);
      nucleotideErrorCount += 1;
      changedSymbols.add(Math.floor(nucleotideIndex / 4));
    }
    symbolErrorCount = changedSymbols.size;
  }
  const receivedSequence = sequence.join('');
  const received = dnaToBuffer(receivedSequence);
  return {
    received,
    originalSequence: includeSequenceDetails ? mappedSequence : null,
    receivedSequence: includeSequenceDetails ? receivedSequence : null,
    erasurePositions,
    symbolErrorCount,
    bitErrorCount,
    nucleotideErrorCount,
  };
}

function runReedSolomonExperiment(original, options = {}) {
  if (!Buffer.isBuffer(original)) throw new TypeError('Experiment input must be a Buffer.');
  const parityLength = options.parityLength ?? 16;
  const mode = options.mode ?? 'NUCLEOTIDE_SUBSTITUTIONS';
  const rate = options.rate ?? 0;
  const seed = options.seed;

  const encodeStartedAt = process.hrtime.bigint();
  const encoded = encodeBuffer(original, parityLength);
  const encodingTimeMs = elapsedMs(encodeStartedAt);
  const encodedByteLength = encoded.codewords.reduce((total, word) => total + word.length, 0);
  reportEncodedSequences(encoded.codewords, bufferToDNA, 'REED_SOLOMON', options);

  const simulationStartedAt = process.hrtime.bigint();
  const channelResults = encoded.codewords.map((codeword, index) =>
    simulateCodewordSymbols(codeword, {
      mode,
      rate,
      seed: ((options.channelSeed ?? seed) + index) % 0x80000000,
      includeSequenceDetails: options.includeSequenceDetails,
    }));
  const simulationTimeMs = elapsedMs(simulationStartedAt);

  const decodingStartedAt = process.hrtime.bigint();
  const attempts = [];
  const recoveredBlocks = [];
  for (let index = 0; index < channelResults.length; index += 1) {
    const channel = channelResults[index];
    try {
      const decoded = correctCodeword(channel.received, parityLength, {
        erasurePositions: channel.erasurePositions,
      });
      attempts.push({
        codewordIndex: index,
        success: true,
        correctedSymbols: decoded.correctedSymbols,
        erasureCount: channel.erasurePositions.length,
        originalSequence: channel.originalSequence,
        corruptedSequence: channel.receivedSequence,
        correctedSequence: bufferToDNA(decoded.correctedCodeword),
      });
      recoveredBlocks.push(decoded.data);
    } catch (error) {
      attempts.push({
        codewordIndex: index,
        success: false,
        correctedSymbols: 0,
        erasureCount: channel.erasurePositions.length,
        errorMessage: error.message,
        originalSequence: channel.originalSequence,
        corruptedSequence: channel.receivedSequence,
        correctedSequence: null,
      });
    }
  }
  const decodingTimeMs = elapsedMs(decodingStartedAt);
  const algorithmRecovered = attempts.every((attempt) => attempt.success)
    ? Buffer.concat(recoveredBlocks).subarray(0, original.length)
    : null;
  const verification = algorithmRecovered
    ? verifyRecovery(original, algorithmRecovered)
    : null;
  const bitErrorCount = channelResults.reduce((total, item) => total + item.bitErrorCount, 0);
  const nucleotideErrorCount = channelResults.reduce(
    (total, item) => total + item.nucleotideErrorCount,
    0,
  );
  const channelSeed = options.channelSeed ?? seed;

  return {
    algorithmName: 'REED_SOLOMON_GF256',
    success: Boolean(verification?.success),
    reasonCode: verification?.success
      ? 'HASH_VERIFIED'
      : (attempts.some((attempt) => !attempt.success) ? 'CORRECTION_FAILED' : 'HASH_MISMATCH'),
    reasonMessage: verification?.success
      ? 'Reed-Solomon corrected the symbol channel and SHA-256 matches the original.'
      : 'Reed-Solomon could not produce a byte-for-byte verified recovery.',
    recoveredBuffer: verification?.success ? algorithmRecovered : null,
    verification,
    configuration: { parityLength, mode, rate, seed, channelSeed },
    encodingTimeMs,
    simulationTimeMs,
    decodingTimeMs,
    encodedByteLength,
    encodedNucleotideCount: encodedByteLength * 4,
    storageOverhead: original.length === 0
      ? 0
      : ((encodedByteLength * 4) - original.length) / original.length,
    statistics: {
      codewordCount: encoded.codewords.length,
      inputSymbolCount: original.length,
      encodedSymbolCount: encodedByteLength,
      encodedNucleotideCount: encodedByteLength * 4,
      inputNucleotideCount: encodedByteLength * 4,
      symbolErrorCount: channelResults.reduce((total, item) => total + item.symbolErrorCount, 0),
      erasureCount: channelResults.reduce((total, item) => total + item.erasurePositions.length, 0),
      bitErrorRate: encodedByteLength === 0
        ? 0
        : bitErrorCount / (encodedByteLength * 8),
      bitErrorCount,
      nucleotideErrorRate: encodedByteLength === 0
        ? 0
        : nucleotideErrorCount / (encodedByteLength * 4),
      nucleotideErrorCount,
      correctedSymbolCount: attempts.reduce((total, attempt) => total + attempt.correctedSymbols, 0),
      failedCodewordCount: attempts.filter((attempt) => !attempt.success).length,
      sequencePreview: attempts.slice(0, 3).map((attempt) => ({
        codewordIndex: attempt.codewordIndex,
        originalSequence: attempt.originalSequence,
        corruptedSequence: attempt.corruptedSequence,
        correctedSequence: attempt.correctedSequence,
      })),
    },
    attempts,
  };
}

function runFountainExperiment(original, options = {}) {
  if (!Buffer.isBuffer(original)) throw new TypeError('Experiment input must be a Buffer.');
  const symbolSize = options.symbolSize ?? 64;
  const overhead = options.overhead ?? 0.5;
  const dropoutRate = options.dropoutRate ?? 0;
  const seed = options.seed;

  const encodeStartedAt = process.hrtime.bigint();
  const encoded = encodeLT(original, { symbolSize, overhead, seed });
  const encodingTimeMs = elapsedMs(encodeStartedAt);
  const encodedByteLength = encoded.symbols.reduce((total, symbol) => total + symbol.payload.length, 0);
  reportEncodedSequences(encoded.symbols, (symbol) => bufferToDNA(symbol.payload), 'FOUNTAIN', options);
  const sequencePreview = encoded.symbols.slice(0, 3).map((symbol) => ({
    symbolIndex: symbol.symbolIndex,
    sequence: bufferToDNA(symbol.payload),
  }));

  const simulationStartedAt = process.hrtime.bigint();
  const channelSeed = options.channelSeed ??
    (((seed ^ 0x5f3759df) >>> 0) % 0x80000000);
  const dropout = simulateSymbolDropout(
    encoded.symbols,
    dropoutRate,
    channelSeed,
  );
  const simulationTimeMs = elapsedMs(simulationStartedAt);

  const decodingStartedAt = process.hrtime.bigint();
  const decoded = decodeLT(dropout.availableSymbols, encoded.metadata);
  const decodingTimeMs = elapsedMs(decodingStartedAt);
  const verification = decoded.success ? verifyRecovery(original, decoded.buffer) : null;
  const reasonCode = verification?.success
    ? 'HASH_VERIFIED'
    : (decoded.success ? 'HASH_MISMATCH' : decoded.decoderStatus);

  return {
    algorithmName: 'LT_FOUNTAIN_PEELING',
    success: Boolean(verification?.success),
    reasonCode,
    reasonMessage: verification?.success
      ? 'LT-like hybrid decoder recovered the file and SHA-256 matches the original.'
      : (decoded.success
        ? 'The reconstructed fountain payload did not match the original SHA-256.'
        : `Fountain decoding stopped with ${decoded.decoderStatus}.`),
    recoveredBuffer: verification?.success ? decoded.buffer : null,
    verification,
    configuration: { symbolSize, overhead, dropoutRate, seed, channelSeed },
    encodingTimeMs,
    simulationTimeMs,
    decodingTimeMs,
    encodedByteLength,
    encodedNucleotideCount: encodedByteLength * 4,
    storageOverhead: original.length === 0
      ? 0
      : ((encodedByteLength * 4) - original.length) / original.length,
    statistics: {
      sourceSymbolCount: encoded.metadata.sourceSymbolCount,
      encodedSymbolCount: encoded.symbols.length,
      availableSymbolCount: dropout.availableSymbols.length,
      droppedSymbolCount: dropout.droppedSymbolCount,
      recoveredSymbolCount: decoded.recoveredSymbolCount,
      unresolvedSymbolCount: decoded.unresolvedSymbolCount,
      unresolvedSymbolIndices: decoded.unresolvedSymbolIndices.slice(
        0,
        MAX_PERSISTED_UNRESOLVED_SYMBOL_INDICES,
      ),
      unresolvedSymbolIndicesTruncated: decoded.unresolvedSymbolIndicesTruncated,
      decoderStatus: decoded.decoderStatus,
      decoderRank: decoded.rank,
      residualVariableCount: decoded.residualVariableCount,
      residualEquationCount: decoded.residualEquationCount,
      eliminationOperationCount: decoded.eliminationOperationCount,
      eliminationMemoryBytes: decoded.eliminationMemoryBytes,
      coefficientEntryCount: decoded.coefficientEntryCount,
      firstExceededResourceLimit: decoded.firstExceededResourceLimit,
      eliminationAttempted: decoded.eliminationAttempted,
      decoderCompleted: decoded.success,
      peelingDecoderCompleted: decoded.peelingCompleted,
      decoderDiagnostics: buildFountainDecoderDiagnostics({
        sourceSymbolCount: encoded.metadata.sourceSymbolCount,
        encodedSymbolCount: encoded.symbols.length,
        availableSymbolCount: dropout.availableSymbols.length,
        recoveredSymbolCount: decoded.recoveredSymbolCount,
        unresolvedSymbolCount: decoded.unresolvedSymbolCount,
        unresolvedSymbolIndices: decoded.unresolvedSymbolIndices,
        unresolvedSymbolIndicesTruncated: decoded.unresolvedSymbolIndicesTruncated,
        decoderStatus: decoded.decoderStatus,
        decoderRank: decoded.rank,
        residualVariableCount: decoded.residualVariableCount,
        residualEquationCount: decoded.residualEquationCount,
        eliminationOperationCount: decoded.eliminationOperationCount,
        eliminationMemoryBytes: decoded.eliminationMemoryBytes,
        coefficientEntryCount: decoded.coefficientEntryCount,
        firstExceededResourceLimit: decoded.firstExceededResourceLimit,
        eliminationAttempted: decoded.eliminationAttempted,
        decoderCompleted: decoded.success,
        peelingDecoderCompleted: decoded.peelingCompleted,
      }),
      inputSymbolCount: encoded.metadata.sourceSymbolCount,
      bitErrorRate: encodedByteLength === 0
        ? 0
        : (dropout.droppedSymbolCount * symbolSize) / encodedByteLength,
      nucleotideErrorRate: encodedByteLength === 0
        ? 0
        : (dropout.droppedSymbolCount * symbolSize) / encodedByteLength,
      encodedNucleotideCount: encodedByteLength * 4,
      sequencePreview: sequencePreview.map((symbol) => ({
        ...symbol,
        isDropped: symbol.symbolIndex >= 0 &&
          !dropout.availableSymbols.some((available) => available.symbolIndex === symbol.symbolIndex),
      })),
    },
    attempts: [],
  };
}

function runCaarComparison(original, options = {}) {
  const calibrationMode = normalizeCaarCalibrationMode(options.caarCalibrationMode);
  const adaptation = calibrationMode === 'DECODER_AWARE'
    ? selectDecoderAwareRedundancy({
        ...options,
        fileSize: original.length,
        calibrationMode,
      })
    : selectAdaptiveRedundancy(options);
  if (adaptation.noFeasibleConfiguration) {
    const error = new RangeError(
      `CAAR decoder-aware calibration found no feasible configuration for ${adaptation.sourceSymbolCount} source symbols.`,
    );
    error.code = 'NO_FEASIBLE_CONFIGURATION';
    error.caarCalibration = {
      mode: calibrationMode,
      selectedCandidate: adaptation.selectedCandidate,
      fixedFallbackSelected: adaptation.fixedFallbackSelected,
      sourceSymbolCount: adaptation.sourceSymbolCount,
      candidates: adaptation.candidates,
      assumptions: adaptation.assumptions,
    };
    throw error;
  }
  const selectedAdaptiveOverhead = adaptation.selectedOverhead;
  const fixedBaselineOverhead = adaptation.fixedBaselineOverhead ??
    adaptation.currentSelector?.fixedBaselineOverhead ??
    options.fixedOverhead ??
    1.5;
  const baseOptions = {
    symbolSize: options.symbolSize ?? 64,
    dropoutRate: options.dropoutRate ?? 0,
    seed: options.seed,
    channelSeed: options.channelSeed,
  };
  const adaptive = runFountainExperiment(original, {
    ...baseOptions,
    overhead: selectedAdaptiveOverhead,
    onEncodedSequence: typeof options.onEncodedSequence === 'function'
      ? (sequence, index) => options.onEncodedSequence(sequence, index, 'ADAPTIVE')
      : undefined,
    onEncodedSequences: typeof options.onEncodedSequences === 'function'
      ? (sequences) => options.onEncodedSequences(sequences, 'ADAPTIVE')
      : undefined,
  });
  const fixed = runFountainExperiment(original, {
    ...baseOptions,
    overhead: fixedBaselineOverhead,
    onEncodedSequence: typeof options.onEncodedSequence === 'function'
      ? (sequence, index) => options.onEncodedSequence(sequence, index, 'FIXED_BASELINE')
      : undefined,
    onEncodedSequences: typeof options.onEncodedSequences === 'function'
      ? (sequences) => options.onEncodedSequences(sequences, 'FIXED_BASELINE')
      : undefined,
  });

  return {
    ...adaptive,
    algorithmName: 'CAAR_ADAPTIVE_REDUNDANCY',
    configuration: {
      ...adaptive.configuration,
      channelClass: adaptation.channelClass ?? adaptation.currentSelector?.channelClass,
      estimatedChannelReliability:
        adaptation.estimatedChannelReliability ??
        adaptation.currentSelector?.estimatedChannelReliability,
      selectedAdaptiveOverhead,
      fixedBaselineOverhead,
      redundancyModel: calibrationMode === 'CURRENT'
        ? adaptation.model
        : adaptation.assumptions,
      minimumOverhead: adaptation.minimumOverhead ??
        adaptation.currentSelector?.minimumOverhead,
      maximumOverhead: adaptation.maximumOverhead ??
        adaptation.currentSelector?.maximumOverhead,
      safetyFactor: adaptation.safetyFactor ??
        adaptation.currentSelector?.safetyFactor,
      caarCalibrationMode: calibrationMode,
      caarCalibration: calibrationMode === 'DECODER_AWARE'
        ? {
            selectedCandidate: adaptation.selectedCandidate,
            fixedFallbackSelected: adaptation.fixedFallbackSelected,
            sourceSymbolCount: adaptation.sourceSymbolCount,
            candidates: adaptation.candidates,
            assumptions: adaptation.assumptions,
          }
        : null,
    },
    statistics: {
      ...adaptive.statistics,
      adaptiveRun: {
        success: adaptive.success,
        recoveredSha256: adaptive.success
          ? adaptive.verification?.recoveredSha256 ?? null
          : null,
        decodeCompletion: adaptive.statistics.decoderCompleted,
        peelingDecoderCompleted: adaptive.statistics.peelingDecoderCompleted,
        decoderStatus: adaptive.statistics.decoderStatus,
        decoderDiagnostics: adaptive.statistics.decoderDiagnostics,
        encodedByteLength: adaptive.encodedByteLength,
        encodedNucleotideCount: adaptive.encodedNucleotideCount,
        encodedSymbolCount: adaptive.statistics.encodedSymbolCount,
        droppedSymbolCount: adaptive.statistics.droppedSymbolCount,
        storageOverhead: adaptive.storageOverhead,
        encodingTimeMs: adaptive.encodingTimeMs,
        decodingTimeMs: adaptive.decodingTimeMs,
      },
      fixedBaselineRun: {
        success: fixed.success,
        recoveredSha256: fixed.success
          ? fixed.verification?.recoveredSha256 ?? null
          : null,
        decodeCompletion: fixed.statistics.decoderCompleted,
        peelingDecoderCompleted: fixed.statistics.peelingDecoderCompleted,
        decoderStatus: fixed.statistics.decoderStatus,
        decoderDiagnostics: fixed.statistics.decoderDiagnostics,
        encodedByteLength: fixed.encodedByteLength,
        encodedNucleotideCount: fixed.encodedNucleotideCount,
        encodedSymbolCount: fixed.statistics.encodedSymbolCount,
        droppedSymbolCount: fixed.statistics.droppedSymbolCount,
        storageOverhead: fixed.storageOverhead,
        encodingTimeMs: fixed.encodingTimeMs,
        decodingTimeMs: fixed.decodingTimeMs,
      },
    },
  };
}

module.exports = {
  simulateCodewordSymbols,
  runReedSolomonExperiment,
  runFountainExperiment,
  runCaarComparison,
};
