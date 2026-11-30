const crypto = require('crypto');
const { encodeDNAFromBuffer, decodeDNA } = require('./dna');
const {
  DEFAULT_CONSTRAINTS,
  normalizeConstraintConfig,
  analyzeDNASequence,
} = require('./constraints');
const { simulateErrors } = require('./simulation');
const {
  runReedSolomonExperiment,
  runFountainExperiment,
  runCaarComparison,
} = require('./correction');
const { calculateSha256, verifyRecovery } = require('./integrity');

const METHODS = Object.freeze(['BASELINE', 'REED_SOLOMON', 'FOUNTAIN', 'CAAR']);
const CHANNEL_TYPES = Object.freeze(['SUBSTITUTION', 'INSERTION', 'DELETION', 'DROPOUT']);
const MAX_PLANNED_TRIALS = 1000;
const DEFAULT_TRIAL_COUNT = 30;
const MIN_TRIAL_COUNT = 2;
const MAX_TRIAL_COUNT = 200;
const METHOD_CHANNEL_SUPPORT = Object.freeze({
  BASELINE: CHANNEL_TYPES,
  REED_SOLOMON: ['SUBSTITUTION'],
  FOUNTAIN: ['DROPOUT'],
  CAAR: ['DROPOUT'],
});
const BITS_BY_BASE = Object.freeze({ A: '00', C: '01', G: '10', T: '11' });

function invalidConfiguration(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function requireUniqueSelection(values, allowed, fieldName, minimum = 1) {
  if (!Array.isArray(values) ||
      values.length < minimum ||
      values.some((value) => !allowed.includes(value)) ||
      new Set(values).size !== values.length) {
    throw invalidConfiguration(`${fieldName} must contain unique supported values.`);
  }
  return [...values];
}

function normalizeEvaluationRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw invalidConfiguration('Evaluation configuration must be an object.');
  }
  const experimentPublicIds = input.experimentPublicIds;
  if (!Array.isArray(experimentPublicIds) ||
      experimentPublicIds.length < 1 ||
      experimentPublicIds.length > 10 ||
      experimentPublicIds.some((id) => typeof id !== 'string' || id.length < 1 || id.length > 64) ||
      new Set(experimentPublicIds).size !== experimentPublicIds.length) {
    throw invalidConfiguration('Select between 1 and 10 unique uploaded experiments.');
  }

  const methods = requireUniqueSelection(input.methods, METHODS, 'Methods', 2);
  const channelTypes = requireUniqueSelection(input.channelTypes, CHANNEL_TYPES, 'Channel types');
  const errorRatesPercent = input.errorRatesPercent;
  if (!Array.isArray(errorRatesPercent) ||
      errorRatesPercent.length < 1 ||
      errorRatesPercent.length > 16 ||
      errorRatesPercent.some((rate) =>
        typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 100) ||
      new Set(errorRatesPercent).size !== errorRatesPercent.length) {
    throw invalidConfiguration('Error rates must contain 1 to 16 unique percentages from 0 to 100.');
  }

  const trialCount = input.trialCount ?? DEFAULT_TRIAL_COUNT;
  if (!Number.isSafeInteger(trialCount) ||
      trialCount < MIN_TRIAL_COUNT ||
      trialCount > MAX_TRIAL_COUNT) {
    throw invalidConfiguration(`Trial count must be between ${MIN_TRIAL_COUNT} and ${MAX_TRIAL_COUNT}.`);
  }
  if (!Number.isSafeInteger(input.seed) || input.seed < 0 || input.seed > 2147483647) {
    throw invalidConfiguration('Master seed must be an integer between 0 and 2147483647.');
  }
  if (input.options !== undefined &&
      (!input.options || typeof input.options !== 'object' || Array.isArray(input.options))) {
    throw invalidConfiguration('Algorithm options must be an object.');
  }
  if (input.constraints !== undefined &&
      (!input.constraints || typeof input.constraints !== 'object' || Array.isArray(input.constraints))) {
    throw invalidConfiguration('Biological constraints must be an object.');
  }

  const options = {
    reedSolomonParityLength: input.options?.reedSolomonParityLength ?? 16,
    fountainSymbolSize: input.options?.fountainSymbolSize ?? 64,
    fountainOverhead: input.options?.fountainOverhead ?? 1.5,
    caarMinimumOverhead: input.options?.caarMinimumOverhead ?? 0.1,
    caarMaximumOverhead: input.options?.caarMaximumOverhead ?? 5,
    caarSafetyFactor: input.options?.caarSafetyFactor ?? 1.5,
    caarCalibrationMode: input.options?.caarCalibrationMode ?? 'CURRENT',
  };
  if (!['CURRENT', 'DECODER_AWARE'].includes(options.caarCalibrationMode)) {
    throw invalidConfiguration('CAAR calibration mode must be CURRENT or DECODER_AWARE.');
  }
  if (!Number.isSafeInteger(options.reedSolomonParityLength) ||
      options.reedSolomonParityLength < 1 ||
      options.reedSolomonParityLength > 254) {
    throw invalidConfiguration('Reed-Solomon parity length must be between 1 and 254.');
  }
  if (!Number.isSafeInteger(options.fountainSymbolSize) ||
      options.fountainSymbolSize < 1 ||
      options.fountainSymbolSize > 4096) {
    throw invalidConfiguration('Fountain symbol size must be between 1 and 4096 bytes.');
  }
  if (!Number.isFinite(options.fountainOverhead) ||
      options.fountainOverhead < 0 ||
      options.fountainOverhead > 20 ||
      !Number.isFinite(options.caarMinimumOverhead) ||
      options.caarMinimumOverhead < 0 ||
      !Number.isFinite(options.caarMaximumOverhead) ||
      options.caarMaximumOverhead > 20 ||
      options.caarMinimumOverhead > options.caarMaximumOverhead ||
      !Number.isFinite(options.caarSafetyFactor) ||
      options.caarSafetyFactor < 0 ||
      options.caarSafetyFactor > 20) {
    throw invalidConfiguration('Fountain or CAAR redundancy settings are outside supported limits.');
  }

  const normalizedConstraints = normalizeConstraintConfig({
    ...DEFAULT_CONSTRAINTS,
    ...(input.constraints || {}),
    policy: 'REPORT',
  });
  const conditions = channelTypes.flatMap((channelType) =>
    errorRatesPercent.map((percent) => {
      const ratePercent = percent;
      const rate = ratePercent / 100;
      const conditionKey = `${channelType}:${ratePercent}`;
      return {
        conditionKey,
        channelType,
        requestedRate: rate,
        requestedRatePercent: ratePercent,
        label: `${channelType.toLowerCase()} ${ratePercent}%`,
      };
    }));

  return {
    experimentPublicIds: [...experimentPublicIds],
    methods,
    conditions,
    trialCount,
    masterSeed: input.seed,
    options,
    constraints: {
      minGcPercent: normalizedConstraints.minGcPercent,
      maxGcPercent: normalizedConstraints.maxGcPercent,
      maxHomopolymerLength: normalizedConstraints.maxHomopolymerLength,
    },
  };
}

function estimateEvaluationWorkload(configuration, datasets) {
  if (!Array.isArray(datasets) || datasets.length !== configuration.experimentPublicIds.length) {
    throw invalidConfiguration('Every selected experiment must be owned and have an uploaded file.');
  }
  const plannedTrialCount = datasets.length *
    configuration.methods.length *
    configuration.conditions.length *
    configuration.trialCount;
  if (plannedTrialCount > MAX_PLANNED_TRIALS) {
    throw invalidConfiguration(
      `Evaluation would create ${plannedTrialCount} trials; the maximum is ${MAX_PLANNED_TRIALS}.`,
    );
  }
  const maximumInputBytesRead = datasets.reduce((total, dataset) =>
    total + Number(dataset.uploadedFile.sizeBytes) *
      configuration.methods.length *
      configuration.conditions.length *
      configuration.trialCount, 0);
  const unsupportedTrialCount = datasets.reduce((total, dataset) => total +
    configuration.conditions.reduce((conditionTotal, condition) =>
      conditionTotal + configuration.methods.filter((method) =>
        !isChannelSupported(method, condition)).length * configuration.trialCount, 0), 0);
  return {
    datasetCount: datasets.length,
    methodCount: configuration.methods.length,
    conditionCount: configuration.conditions.length,
    trialsPerCondition: configuration.trialCount,
    plannedTrialCount,
    unsupportedTrialCount,
    maximumInputBytesRead,
    maximumInputMiBRead: maximumInputBytesRead / (1024 * 1024),
  };
}

function isChannelSupported(method, condition) {
  return condition.requestedRate === 0 || METHOD_CHANNEL_SUPPORT[method].includes(condition.channelType);
}

function seedFromKey(key, usedSeeds) {
  for (let nonce = 0; nonce < 0x7fffffff; nonce += 1) {
    const seed = crypto.createHash('sha256')
      .update(`${key}|${nonce}`)
      .digest()
      .readUInt32BE(0) & 0x7fffffff;
    if (!usedSeeds.has(seed)) {
      usedSeeds.add(seed);
      return seed;
    }
  }
  throw new Error('Unable to allocate a unique deterministic random seed.');
}

function buildEvaluationTrials(configuration, datasets) {
  const workload = estimateEvaluationWorkload(configuration, datasets);
  const usedSeeds = new Set();
  const pairedSeeds = new Map();
  const trials = [];

  for (const dataset of datasets) {
    for (const condition of configuration.conditions) {
      for (let trialIndex = 0; trialIndex < configuration.trialCount; trialIndex += 1) {
        const pairedKey = [
          configuration.masterSeed,
          dataset.uploadedFile.sha256,
          condition.conditionKey,
          trialIndex,
        ].join('|');
        const channelSeed = seedFromKey(`${pairedKey}|channel`, usedSeeds);
        pairedSeeds.set(pairedKey, channelSeed);
        for (const method of configuration.methods) {
          const supported = isChannelSupported(method, condition);
          const algorithmSeed = seedFromKey(`${pairedKey}|algorithm|${method}`, usedSeeds);
          trials.push({
            experimentId: dataset.id,
            datasetPublicId: dataset.publicId,
            datasetSizeBytes: Number(dataset.uploadedFile.sizeBytes),
            datasetSha256: dataset.uploadedFile.sha256,
            method,
            conditionKey: condition.conditionKey,
            condition: {
              channelType: condition.channelType,
              requestedRate: condition.requestedRate,
              requestedRatePercent: condition.requestedRatePercent,
              label: condition.label,
            },
            trialIndex,
            channelSeed: pairedSeeds.get(pairedKey),
            algorithmSeed,
            configuration: {
              method,
              conditionKey: condition.conditionKey,
              options: configuration.options,
            },
            status: supported ? 'PENDING' : 'UNSUPPORTED',
            reasonCode: supported ? null : 'CHANNEL_UNSUPPORTED',
            reasonMessage: supported
              ? null
              : `${method} does not currently implement ${condition.channelType} correction; this planned trial is retained as unsupported.`,
          });
        }
      }
    }
  }

  if (trials.length !== workload.plannedTrialCount) {
    throw new Error('Evaluation trial plan does not match the workload estimate.');
  }
  return { workload, trials };
}

function runConstraintAnalysis(sequences, inputConstraints) {
  const accumulator = createConstraintAccumulator(inputConstraints);
  for (const sequence of sequences) accumulator.add(sequence);
  return accumulator.finish();
}

function createConstraintAccumulator(inputConstraints) {
  const configuration = {
    ...DEFAULT_CONSTRAINTS,
    ...inputConstraints,
    maxSequenceLength: Number.MAX_SAFE_INTEGER,
    policy: 'REPORT',
  };
  let encodedStrandCount = 0;
  let gcApplicableStrandCount = 0;
  let gcCompliantStrandCount = 0;
  let homopolymerCompliantStrandCount = 0;
  return {
    add(sequence) {
      if (sequence.length === 0) return;
      const result = analyzeDNASequence(
        sequence,
        { nucleotideLength: sequence.length },
        configuration,
      );
      encodedStrandCount += 1;
      if (result.gcPercent !== null) {
        gcApplicableStrandCount += 1;
        if (result.gcPercent >= configuration.minGcPercent &&
            result.gcPercent <= configuration.maxGcPercent) {
          gcCompliantStrandCount += 1;
        }
      }
      if (!result.issues.some((issue) => issue.code === 'HOMOPOLYMER_TOO_LONG')) {
        homopolymerCompliantStrandCount += 1;
      }
    },
    finish() {
      return {
        encodedStrandCount,
        gcApplicableStrandCount,
        gcCompliantStrandCount,
        gcCompliancePercent: gcApplicableStrandCount === 0
          ? null
          : (gcCompliantStrandCount / gcApplicableStrandCount) * 100,
        homopolymerCompliantStrandCount,
        homopolymerCompliancePercent: encodedStrandCount === 0
          ? null
          : (homopolymerCompliantStrandCount / encodedStrandCount) * 100,
      };
    },
  };
}

function calculateStorageMetrics(nucleotideCount, codedPayloadByteCount, originalByteCount) {
  if (originalByteCount === 0 ||
      !Number.isFinite(nucleotideCount) ||
      !Number.isFinite(codedPayloadByteCount)) {
    return {
      dnaBitEquivalentStorageOverheadPercent: null,
      nucleotideExpansionFactor: null,
      redundancyOverheadPercent: null,
    };
  }
  return {
    dnaBitEquivalentStorageOverheadPercent:
      (((nucleotideCount * 2 / 8) - originalByteCount) / originalByteCount) * 100,
    nucleotideExpansionFactor: nucleotideCount / originalByteCount,
    redundancyOverheadPercent:
      ((codedPayloadByteCount - originalByteCount) / originalByteCount) * 100,
  };
}

function getErrorRateField(channelType) {
  return {
    SUBSTITUTION: 'substitutionRate',
    INSERTION: 'insertionRate',
    DELETION: 'deletionRate',
    DROPOUT: 'dropoutRate',
  }[channelType];
}

function getBaselineResult(originalBuffer, condition, channelSeed, constraints) {
  const encodingStartedAt = process.hrtime.bigint();
  const encoded = encodeDNAFromBuffer(originalBuffer, { chunkSize: 4096 });
  const encodingTimeMs = Number(process.hrtime.bigint() - encodingStartedAt) / 1e6;
  const encodedSequences = encoded.chunks.map((chunk) => chunk.sequence);
  const constraintMetrics = runConstraintAnalysis(encodedSequences, constraints);
  const errorRateField = getErrorRateField(condition.channelType);
  const simulationStartedAt = process.hrtime.bigint();
  const simulation = simulateErrors(encoded.chunks, {
    errorTypes: [condition.channelType],
    [errorRateField]: condition.requestedRate,
    seed: channelSeed,
  });
  const simulationTimeMs = Number(process.hrtime.bigint() - simulationStartedAt) / 1e6;
  const corruptedChunks = [];
  let observedOffset = 0;
  for (const chunk of simulation.chunks) {
    corruptedChunks.push({
      chunkIndex: chunk.chunkIndex,
      sequence: chunk.corruptedSequence,
      nucleotideOffset: observedOffset,
      nucleotideLength: chunk.corruptedSequence.length,
    });
    observedOffset += chunk.corruptedSequence.length;
  }

  let decoderCompleted = false;
  let verification = null;
  let decodingTimeMs = 0;
  let reasonCode = null;
  let reasonMessage = null;
  const decodingStartedAt = process.hrtime.bigint();
  try {
    const decoded = decodeDNA(corruptedChunks, {
      originalBitLength: originalBuffer.length * 8,
      originalByteLength: originalBuffer.length,
      paddingLength: encoded.paddingLength,
      expectedChunkCount: encoded.expectedChunkCount,
      totalNucleotideLength: encoded.totalNucleotideLength,
      chunkSize: encoded.chunkSize,
    });
    decoderCompleted = true;
    verification = verifyRecovery(originalBuffer, decoded.buffer);
    if (!verification.success) {
      reasonCode = 'HASH_MISMATCH';
      reasonMessage = 'Decoder returned bytes that do not exactly match the uploaded file.';
    }
  } catch (error) {
    reasonCode = 'DECODING_FAILED';
    reasonMessage = error.message;
  }
  decodingTimeMs = Number(process.hrtime.bigint() - decodingStartedAt) / 1e6;

  const inputNucleotideCount = simulation.statistics.inputNucleotideCount;
  const droppedNucleotideCount = simulation.chunks
    .filter((chunk) => chunk.isDropped)
    .reduce((total, chunk) => total + chunk.inputNucleotideCount, 0);
  const nucleotideErrorCount = simulation.statistics.substitutionCount +
    simulation.statistics.insertionCount +
    simulation.statistics.deletionCount +
    droppedNucleotideCount;
  const bitErrorCount = condition.channelType === 'SUBSTITUTION'
    ? countSubstitutionBitErrors(simulation.chunks)
    : null;
  const bitErrorRate = bitErrorCount === null || inputNucleotideCount === 0
    ? null
    : bitErrorCount / (inputNucleotideCount * 2);
  const bitErasureRate = condition.channelType === 'DROPOUT' && inputNucleotideCount > 0
    ? (droppedNucleotideCount * 2) / (inputNucleotideCount * 2)
    : null;
  const realizedErrorCount = {
    SUBSTITUTION: simulation.statistics.substitutionCount,
    INSERTION: simulation.statistics.insertionCount,
    DELETION: simulation.statistics.deletionCount,
    DROPOUT: simulation.statistics.droppedStrandCount,
  }[condition.channelType];
  const opportunityCount = condition.channelType === 'DROPOUT'
    ? simulation.statistics.chunkCount
    : inputNucleotideCount;
  const realizedErrorRate = opportunityCount === 0
    ? null
    : realizedErrorCount / opportunityCount;

  return {
    decoderCompleted,
    verification,
    reasonCode,
    reasonMessage,
    encodedByteLength: originalBuffer.length,
    encodedNucleotideCount: encoded.totalNucleotideLength,
    encodedPayloadByteCount: originalBuffer.length,
    encodingTimeMs,
    simulationTimeMs,
    decodingTimeMs,
    channel: {
      inputNucleotideCount,
      outputNucleotideCount: simulation.statistics.outputNucleotideCount,
      substitutionCount: simulation.statistics.substitutionCount,
      insertionCount: simulation.statistics.insertionCount,
      deletionCount: simulation.statistics.deletionCount,
      droppedStrandCount: simulation.statistics.droppedStrandCount,
      droppedNucleotideCount,
      nucleotideErrorCount,
      realizedErrorCount,
      opportunityCount,
      realizedErrorRate,
      bitErrorCount,
      bitErrorRate,
      bitErasureRate,
    },
    constraintMetrics,
  };
}

function countSubstitutionBitErrors(chunks) {
  let bitErrors = 0;
  for (const chunk of chunks) {
    if (chunk.isDropped || chunk.originalSequence.length !== chunk.corruptedSequence.length) return null;
    for (let index = 0; index < chunk.originalSequence.length; index += 1) {
      const originalPair = Number.parseInt(BITS_BY_BASE[chunk.originalSequence[index]], 2);
      const corruptedPair = Number.parseInt(BITS_BY_BASE[chunk.corruptedSequence[index]], 2);
      let difference = originalPair ^ corruptedPair;
      while (difference !== 0) {
        bitErrors += 1;
        difference &= difference - 1;
      }
    }
  }
  return bitErrors;
}

function calculateNucleotideErrorRate(channel) {
  if (channel.inputNucleotideCount === 0) return null;
  return channel.nucleotideErrorCount / channel.inputNucleotideCount;
}

function buildTrialMetrics({
  result,
  method,
  condition,
  originalBuffer,
  memoryBefore,
  memoryAfter,
  recoveryTimeMs,
}) {
  const exact = Boolean(result.verification?.success);
  const encodedNucleotideCount = result.encodedNucleotideCount ?? null;
  const encodedByteLength = result.encodedByteLength ?? null;
  const storage = calculateStorageMetrics(
    encodedNucleotideCount,
    result.encodedPayloadByteCount ?? encodedByteLength,
    originalBuffer.length,
  );
  const channel = result.channel;
  const metrics = {
    decodeCompletion: result.decoderCompleted,
    recoverySuccess: exact,
    exactFileReconstruction: exact,
    bitErrorRate: channel?.bitErrorRate ?? null,
    bitErasureRate: channel?.bitErasureRate ?? null,
    nucleotideErrorRate: channel ? calculateNucleotideErrorRate(channel) : null,
    requestedErrorRate: condition.requestedRate,
    realizedErrorCount: channel?.realizedErrorCount ?? null,
    realizedErrorRate: channel?.realizedErrorRate ?? null,
    substitutionCount: channel?.substitutionCount ?? null,
    insertionCount: channel?.insertionCount ?? null,
    deletionCount: channel?.deletionCount ?? null,
    droppedStrandCount: channel?.droppedStrandCount ?? null,
    droppedNucleotideCount: channel?.droppedNucleotideCount ?? null,
    inputNucleotideCount: channel?.inputNucleotideCount ?? encodedNucleotideCount,
    outputNucleotideCount: channel?.outputNucleotideCount ?? null,
    encodedNucleotideCount,
    encodedPayloadByteCount: result.encodedPayloadByteCount ?? encodedByteLength,
    originalByteCount: originalBuffer.length,
    ...storage,
    gcCompliancePercent: result.constraintMetrics?.gcCompliancePercent ?? null,
    gcApplicableStrandCount: result.constraintMetrics?.gcApplicableStrandCount ?? 0,
    gcCompliantStrandCount: result.constraintMetrics?.gcCompliantStrandCount ?? 0,
    homopolymerCompliancePercent: result.constraintMetrics?.homopolymerCompliancePercent ?? null,
    homopolymerCompliantStrandCount: result.constraintMetrics?.homopolymerCompliantStrandCount ?? 0,
    encodedStrandCount: result.constraintMetrics?.encodedStrandCount ?? 0,
    encodingTimeMs: result.encodingTimeMs ?? null,
    decodingTimeMs: result.decodingTimeMs ?? null,
    recoveryTimeMs,
    processWideHeapUsedDeltaBytes: memoryAfter.heapUsed - memoryBefore.heapUsed,
    processWideRssDeltaBytes: memoryAfter.rss - memoryBefore.rss,
    caarAdaptiveRecoverySuccess: null,
    caarAdaptiveRecoveredSha256: null,
    caarAdaptiveDecodeCompletion: null,
    caarFixedRecoverySuccess: null,
    caarFixedRecoveredSha256: null,
    caarFixedDecodeCompletion: null,
    fountainDecoderDiagnostics: null,
    caarAdaptiveDecoderDiagnostics: null,
    caarFixedDecoderDiagnostics: null,
    caarAdaptiveDnaBitEquivalentStorageOverheadPercent: null,
    caarFixedDnaBitEquivalentStorageOverheadPercent: null,
    caarAdaptiveRedundancyOverheadPercent: null,
    caarFixedRedundancyOverheadPercent: null,
    caarRecoveryDifference: null,
    caarStorageOverheadDifferencePercent: null,
    caarRedundancyOverheadDifferencePercent: null,
    caarAdaptiveGcCompliancePercent: null,
    caarFixedGcCompliancePercent: null,
    caarAdaptiveHomopolymerCompliancePercent: null,
    caarFixedHomopolymerCompliancePercent: null,
    caarSelectedAdaptiveOverhead: null,
    caarFixedRealizedErrorRate: null,
    caarFixedRealizedErrorCount: null,
    caarFixedInputNucleotideCount: null,
    caarFixedOutputNucleotideCount: null,
    caarFixedDroppedStrandCount: null,
    caarFixedDroppedNucleotideCount: null,
    caarFixedNucleotideErrorRate: null,
    selectedAdaptiveOverhead: null,
    fixedBaselineOverhead: null,
  };

  if (method === 'FOUNTAIN') {
    metrics.fountainDecoderDiagnostics = result.fountainDecoderDiagnostics ?? null;
  }

  if (method === 'CAAR' && result.caar) {
    const adaptive = result.caar.adaptive;
    const fixed = result.caar.fixed;
    metrics.caarFixedRealizedErrorRate = fixed.channel.realizedErrorRate;
    metrics.caarFixedRealizedErrorCount = fixed.channel.realizedErrorCount;
    metrics.caarFixedInputNucleotideCount = fixed.channel.inputNucleotideCount;
    metrics.caarFixedOutputNucleotideCount = fixed.channel.outputNucleotideCount;
    metrics.caarFixedDroppedStrandCount = fixed.channel.droppedStrandCount;
    metrics.caarFixedDroppedNucleotideCount = fixed.channel.droppedNucleotideCount;
    metrics.caarFixedNucleotideErrorRate = calculateNucleotideErrorRate(fixed.channel);
    metrics.caarAdaptiveRecoverySuccess = adaptive.recoverySuccess;
    metrics.caarAdaptiveRecoveredSha256 = adaptive.recoveredSha256;
    metrics.caarAdaptiveDecodeCompletion = adaptive.decodeCompletion;
    metrics.caarFixedRecoverySuccess = fixed.recoverySuccess;
    metrics.caarFixedRecoveredSha256 = fixed.recoveredSha256;
    metrics.caarFixedDecodeCompletion = fixed.decodeCompletion;
    metrics.caarAdaptiveDecoderDiagnostics = adaptive.decoderDiagnostics;
    metrics.caarFixedDecoderDiagnostics = fixed.decoderDiagnostics;
    metrics.caarAdaptiveDnaBitEquivalentStorageOverheadPercent =
      adaptive.dnaBitEquivalentStorageOverheadPercent;
    metrics.caarFixedDnaBitEquivalentStorageOverheadPercent =
      fixed.dnaBitEquivalentStorageOverheadPercent;
    metrics.caarAdaptiveRedundancyOverheadPercent = adaptive.redundancyOverheadPercent;
    metrics.caarFixedRedundancyOverheadPercent = fixed.redundancyOverheadPercent;
    metrics.caarAdaptiveGcCompliancePercent =
      result.constraintMetrics?.gcCompliancePercent ?? null;
    metrics.caarFixedGcCompliancePercent =
      result.fixedConstraintMetrics?.gcCompliancePercent ?? null;
    metrics.caarAdaptiveHomopolymerCompliancePercent =
      result.constraintMetrics?.homopolymerCompliancePercent ?? null;
    metrics.caarFixedHomopolymerCompliancePercent =
      result.fixedConstraintMetrics?.homopolymerCompliancePercent ?? null;
    metrics.caarRecoveryDifference =
      Number(adaptive.recoverySuccess) - Number(fixed.recoverySuccess);
    metrics.caarStorageOverheadDifferencePercent =
      adaptive.dnaBitEquivalentStorageOverheadPercent === null ||
      fixed.dnaBitEquivalentStorageOverheadPercent === null
        ? null
        : adaptive.dnaBitEquivalentStorageOverheadPercent -
          fixed.dnaBitEquivalentStorageOverheadPercent;
    metrics.caarRedundancyOverheadDifferencePercent =
      adaptive.redundancyOverheadPercent === null || fixed.redundancyOverheadPercent === null
        ? null
        : adaptive.redundancyOverheadPercent - fixed.redundancyOverheadPercent;
    metrics.selectedAdaptiveOverhead = result.caar.selectedAdaptiveOverhead;
    metrics.caarSelectedAdaptiveOverhead = result.caar.selectedAdaptiveOverhead;
    metrics.fixedBaselineOverhead = result.caar.fixedBaselineOverhead;
  }

  return metrics;
}

function summarizeCodedResult(result, originalBuffer, sequences, constraints, channel, decoderCompleted) {
  const constraintMetrics = runConstraintAnalysis(sequences, constraints);
  return {
    decoderCompleted,
    verification: result.verification,
    reasonCode: result.reasonCode,
    reasonMessage: result.reasonMessage,
    encodedByteLength: result.encodedByteLength,
    encodedNucleotideCount: result.encodedNucleotideCount,
    encodedPayloadByteCount: result.encodedByteLength,
    encodingTimeMs: result.encodingTimeMs,
    simulationTimeMs: result.simulationTimeMs,
    decodingTimeMs: result.decodingTimeMs,
    constraintMetrics,
    channel,
  };
}

function runAlgorithmTrial({ originalBuffer, trial, options, constraints }) {
  if (!Buffer.isBuffer(originalBuffer)) throw new TypeError('Evaluation input must be a Buffer.');
  if (trial.status === 'UNSUPPORTED') {
    return {
      status: 'UNSUPPORTED',
      reasonCode: trial.reasonCode,
      reasonMessage: trial.reasonMessage,
      metrics: null,
    };
  }

  const memoryBefore = process.memoryUsage();
  const startedAt = process.hrtime.bigint();
  const { condition } = trial;
  let result;

  if (trial.method === 'BASELINE') {
    result = getBaselineResult(originalBuffer, condition, trial.channelSeed, constraints);
  } else if (trial.method === 'REED_SOLOMON') {
    const constraintAccumulator = createConstraintAccumulator(constraints);
    const algorithmResult = runReedSolomonExperiment(originalBuffer, {
      parityLength: options.reedSolomonParityLength,
      mode: 'NUCLEOTIDE_SUBSTITUTIONS',
      rate: condition.requestedRate,
      seed: trial.algorithmSeed,
      channelSeed: trial.channelSeed,
      includeSequenceDetails: false,
      onEncodedSequence: (sequence) => constraintAccumulator.add(sequence),
    });
    const constraintMetrics = constraintAccumulator.finish();
    const encodedNucleotideCount = algorithmResult.encodedNucleotideCount;
    const denominator = encodedNucleotideCount;
    const channel = {
      inputNucleotideCount: denominator,
      outputNucleotideCount: denominator,
      substitutionCount: algorithmResult.statistics.nucleotideErrorCount,
      insertionCount: 0,
      deletionCount: 0,
      droppedStrandCount: 0,
      droppedNucleotideCount: 0,
      nucleotideErrorCount: algorithmResult.statistics.nucleotideErrorCount,
      realizedErrorCount: algorithmResult.statistics.nucleotideErrorCount,
      opportunityCount: denominator,
      realizedErrorRate: denominator === 0
        ? null
        : algorithmResult.statistics.nucleotideErrorCount / denominator,
      bitErrorCount: algorithmResult.statistics.bitErrorCount,
      bitErrorRate: denominator === 0
        ? null
        : algorithmResult.statistics.bitErrorCount / (denominator * 2),
      bitErasureRate: null,
    };
    result = summarizeCodedResult(
      algorithmResult,
      originalBuffer,
      [],
      constraints,
      channel,
      algorithmResult.statistics.failedCodewordCount === 0,
    );
    result.constraintMetrics = constraintMetrics;
  } else if (trial.method === 'FOUNTAIN') {
    const constraintAccumulator = createConstraintAccumulator(constraints);
    const algorithmResult = runFountainExperiment(originalBuffer, {
      symbolSize: options.fountainSymbolSize,
      overhead: options.fountainOverhead,
      dropoutRate: condition.requestedRate,
      seed: trial.algorithmSeed,
      channelSeed: trial.channelSeed,
      onEncodedSequence: (sequence) => constraintAccumulator.add(sequence),
    });
    const constraintMetrics = constraintAccumulator.finish();
    const channel = buildFountainChannelMetrics(algorithmResult);
    const unresolved = !algorithmResult.success;
    result = summarizeCodedResult(
      algorithmResult,
      originalBuffer,
      [],
      constraints,
      channel,
      !unresolved,
    );
    result.constraintMetrics = constraintMetrics;
    result.fountainDecoderDiagnostics = algorithmResult.statistics.decoderDiagnostics;
  } else if (trial.method === 'CAAR') {
    const adaptiveConstraintAccumulator = createConstraintAccumulator(constraints);
    const fixedConstraintAccumulator = createConstraintAccumulator(constraints);
    let algorithmResult;
    try {
      algorithmResult = runCaarComparison(originalBuffer, {
        symbolSize: options.fountainSymbolSize,
        dropoutRate: condition.requestedRate,
        seed: trial.algorithmSeed,
        channelSeed: trial.channelSeed,
        fixedOverhead: options.fountainOverhead,
        minimumOverhead: options.caarMinimumOverhead,
        maximumOverhead: options.caarMaximumOverhead,
        safetyFactor: options.caarSafetyFactor,
        caarCalibrationMode: options.caarCalibrationMode,
        onEncodedSequence: (sequence, index, variant) => {
          const accumulator = variant === 'ADAPTIVE'
            ? adaptiveConstraintAccumulator
            : fixedConstraintAccumulator;
          accumulator.add(sequence);
        },
      });
    } catch (error) {
      if (error.code !== 'NO_FEASIBLE_CONFIGURATION') throw error;
      return {
        status: 'FAILED',
        reasonCode: error.code,
        reasonMessage: error.message,
        originalSha256: calculateSha256(originalBuffer),
        recoveredSha256: null,
        metrics: null,
        details: {
          caarCalibrationMode: options.caarCalibrationMode ?? 'CURRENT',
          caarCalibration: error.caarCalibration,
        },
      };
    }
    const adaptiveConstraintMetrics = adaptiveConstraintAccumulator.finish();
    const fixedConstraintMetrics = fixedConstraintAccumulator.finish();
    const channel = buildFountainChannelMetrics(algorithmResult);
    const fixedChannel = buildFountainChannelMetrics(
      algorithmResult,
      algorithmResult.statistics.fixedBaselineRun,
    );
    const unresolved = !algorithmResult.statistics.adaptiveRun.success;
    const adaptive = {
      recoverySuccess: algorithmResult.statistics.adaptiveRun.success,
      recoveredSha256: algorithmResult.statistics.adaptiveRun.recoveredSha256,
      decodeCompletion: algorithmResult.statistics.adaptiveRun.decodeCompletion,
      decoderDiagnostics: algorithmResult.statistics.adaptiveRun.decoderDiagnostics,
      channel,
      dnaBitEquivalentStorageOverheadPercent:
        calculateStorageMetrics(
          algorithmResult.statistics.adaptiveRun.encodedNucleotideCount,
          algorithmResult.statistics.adaptiveRun.encodedByteLength,
          originalBuffer.length,
        ).dnaBitEquivalentStorageOverheadPercent,
      redundancyOverheadPercent:
        calculateStorageMetrics(
          algorithmResult.statistics.adaptiveRun.encodedNucleotideCount,
          algorithmResult.statistics.adaptiveRun.encodedByteLength,
          originalBuffer.length,
        ).redundancyOverheadPercent,
    };
    const fixed = {
      recoverySuccess: algorithmResult.statistics.fixedBaselineRun.success,
      recoveredSha256: algorithmResult.statistics.fixedBaselineRun.recoveredSha256,
      decodeCompletion: algorithmResult.statistics.fixedBaselineRun.decodeCompletion,
      decoderDiagnostics: algorithmResult.statistics.fixedBaselineRun.decoderDiagnostics,
      channel: fixedChannel,
      dnaBitEquivalentStorageOverheadPercent:
        calculateStorageMetrics(
          algorithmResult.statistics.fixedBaselineRun.encodedNucleotideCount,
          algorithmResult.statistics.fixedBaselineRun.encodedByteLength,
          originalBuffer.length,
        ).dnaBitEquivalentStorageOverheadPercent,
      redundancyOverheadPercent:
        calculateStorageMetrics(
          algorithmResult.statistics.fixedBaselineRun.encodedNucleotideCount,
          algorithmResult.statistics.fixedBaselineRun.encodedByteLength,
          originalBuffer.length,
        ).redundancyOverheadPercent,
    };
    result = summarizeCodedResult(
      algorithmResult,
      originalBuffer,
      [],
      constraints,
      channel,
      !unresolved,
    );
    result.constraintMetrics = adaptiveConstraintMetrics;
    result.caar = {
      adaptive,
      fixed,
      selectedAdaptiveOverhead: algorithmResult.configuration.selectedAdaptiveOverhead,
      fixedBaselineOverhead: algorithmResult.configuration.fixedBaselineOverhead,
      calibrationMode: algorithmResult.configuration.caarCalibrationMode,
      calibration: algorithmResult.configuration.caarCalibration,
    };
    result.fixedConstraintMetrics = fixedConstraintMetrics;
  } else {
    throw new Error(`Unsupported evaluation method: ${trial.method}.`);
  }

  const memoryAfter = process.memoryUsage();
  const recoveryTimeMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
  const metrics = buildTrialMetrics({
    result,
    method: trial.method,
    condition,
    originalBuffer,
    memoryBefore,
    memoryAfter,
    recoveryTimeMs,
  });
  if (trial.method === 'CAAR' && result.fixedConstraintMetrics) {
    metrics.caarFixedEncodedStrandCount = result.fixedConstraintMetrics.encodedStrandCount;
  }

  return {
    status: 'COMPLETED',
    reasonCode: result.reasonCode,
    reasonMessage: result.reasonMessage,
    originalSha256: calculateSha256(originalBuffer),
    recoveredSha256: result.verification?.recoveredSha256 ?? null,
    metrics,
    details: {
      channelType: condition.channelType,
      requestedRate: condition.requestedRate,
      requestedRatePercent: condition.requestedRatePercent,
      channelSeed: trial.channelSeed,
      algorithmSeed: trial.algorithmSeed,
      encodedByteLength: result.encodedByteLength,
      encodedNucleotideCount: result.encodedNucleotideCount,
      encodingTimeMs: result.encodingTimeMs,
      simulationTimeMs: result.simulationTimeMs,
      decodingTimeMs: result.decodingTimeMs,
      recoveryTimeMs,
      caar: trial.method === 'CAAR'
        ? {
          adaptive: {
            recoverySuccess: result.caar.adaptive.recoverySuccess,
            recoveredSha256: result.caar.adaptive.recoveredSha256,
            decodeCompletion: result.caar.adaptive.decodeCompletion,
            decoderDiagnostics: result.caar.adaptive.decoderDiagnostics,
            channel: result.caar.adaptive.channel,
            dnaBitEquivalentStorageOverheadPercent:
              result.caar.adaptive.dnaBitEquivalentStorageOverheadPercent,
            redundancyOverheadPercent: result.caar.adaptive.redundancyOverheadPercent,
            preChannelConstraintMetrics: result.constraintMetrics,
          },
          fixed: {
            recoverySuccess: result.caar.fixed.recoverySuccess,
            recoveredSha256: result.caar.fixed.recoveredSha256,
            decodeCompletion: result.caar.fixed.decodeCompletion,
            decoderDiagnostics: result.caar.fixed.decoderDiagnostics,
            channel: result.caar.fixed.channel,
            dnaBitEquivalentStorageOverheadPercent:
              result.caar.fixed.dnaBitEquivalentStorageOverheadPercent,
            redundancyOverheadPercent: result.caar.fixed.redundancyOverheadPercent,
            preChannelConstraintMetrics: result.fixedConstraintMetrics,
          },
          selectedAdaptiveOverhead: result.caar.selectedAdaptiveOverhead,
          fixedBaselineOverhead: result.caar.fixedBaselineOverhead,
          calibrationMode: result.caar.calibrationMode,
          calibration: result.caar.calibration,
        }
        : null,
      fountainDecoderDiagnostics: trial.method === 'FOUNTAIN'
        ? result.fountainDecoderDiagnostics
        : null,
    },
  };
}

function buildFountainChannelMetrics(result, runStatistics = result.statistics) {
  const encodedByteLength = runStatistics.encodedByteLength ?? result.encodedByteLength;
  const encodedNucleotideCount = runStatistics.encodedNucleotideCount ?? encodedByteLength * 4;
  const inputNucleotideCount = encodedNucleotideCount;
  const droppedNucleotideCount =
    runStatistics.droppedSymbolCount * result.configuration.symbolSize * 4;
  const droppedBitCount =
    runStatistics.droppedSymbolCount * result.configuration.symbolSize * 8;
  const totalEncodedBits = encodedByteLength * 8;
  const totalEncodedNucleotides = encodedByteLength * 4;
  const opportunityCount = runStatistics.encodedSymbolCount;
  return {
    inputNucleotideCount,
    outputNucleotideCount: inputNucleotideCount - droppedNucleotideCount,
    substitutionCount: 0,
    insertionCount: 0,
    deletionCount: 0,
    droppedStrandCount: runStatistics.droppedSymbolCount,
    droppedNucleotideCount,
    nucleotideErrorCount: droppedNucleotideCount,
    realizedErrorCount: runStatistics.droppedSymbolCount,
    opportunityCount,
    realizedErrorRate: opportunityCount === 0
      ? null
      : runStatistics.droppedSymbolCount / opportunityCount,
    bitErrorCount: null,
    bitErrorRate: null,
    bitErasureRate: totalEncodedBits === 0
      ? null
      : droppedBitCount / totalEncodedBits,
    nucleotideErasureRate: totalEncodedNucleotides === 0
      ? null
      : droppedNucleotideCount / totalEncodedNucleotides,
  };
}

module.exports = {
  METHODS,
  CHANNEL_TYPES,
  MAX_PLANNED_TRIALS,
  DEFAULT_TRIAL_COUNT,
  MIN_TRIAL_COUNT,
  MAX_TRIAL_COUNT,
  METHOD_CHANNEL_SUPPORT,
  normalizeEvaluationRequest,
  estimateEvaluationWorkload,
  isChannelSupported,
  buildEvaluationTrials,
  runConstraintAnalysis,
  calculateStorageMetrics,
  runAlgorithmTrial,
};
