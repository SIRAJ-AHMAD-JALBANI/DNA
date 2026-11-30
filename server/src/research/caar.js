const CHANNEL_CLASSES = Object.freeze([
  { name: 'EXCELLENT', maximumDropoutRate: 0.01 },
  { name: 'GOOD', maximumDropoutRate: 0.05 },
  { name: 'DEGRADED', maximumDropoutRate: 0.15 },
  { name: 'POOR', maximumDropoutRate: 1 },
]);

function normalizeCaarConfiguration(input = {}) {
  const config = {
    dropoutRate: input.dropoutRate ?? 0,
    fixedOverhead: input.fixedOverhead ?? 0.5,
    minimumOverhead: input.minimumOverhead ?? 0.1,
    maximumOverhead: input.maximumOverhead ?? 5,
    safetyFactor: input.safetyFactor ?? 1.5,
  };
  for (const [field, value] of Object.entries(config)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new RangeError(`${field} must be a finite number.`);
    }
  }
  if (config.dropoutRate < 0 || config.dropoutRate > 1) {
    throw new RangeError('Estimated dropout rate must be between 0 and 1.');
  }
  if (config.fixedOverhead < 0 || config.fixedOverhead > 20 ||
      config.minimumOverhead < 0 || config.maximumOverhead > 20 ||
      config.minimumOverhead > config.maximumOverhead ||
      config.safetyFactor < 0 || config.safetyFactor > 20) {
    throw new RangeError('CAAR overhead bounds or safety factor are invalid.');
  }
  return config;
}

function classifyChannel(dropoutRate) {
  return CHANNEL_CLASSES.find((channel) => dropoutRate <= channel.maximumDropoutRate).name;
}

function selectAdaptiveRedundancy(input) {
  const config = normalizeCaarConfiguration(input);
  const channelReliability = 1 - config.dropoutRate;
  const estimatedLossOdds = config.dropoutRate === 1
    ? Number.POSITIVE_INFINITY
    : config.dropoutRate / channelReliability;
  const requestedOverhead = config.dropoutRate === 1
    ? config.maximumOverhead
    : config.minimumOverhead + config.safetyFactor * estimatedLossOdds;
  const selectedOverhead = Math.min(
    config.maximumOverhead,
    Math.max(config.minimumOverhead, requestedOverhead),
  );

  return {
    channelClass: classifyChannel(config.dropoutRate),
    estimatedDropoutRate: config.dropoutRate,
    estimatedChannelReliability: channelReliability,
    minimumOverhead: config.minimumOverhead,
    maximumOverhead: config.maximumOverhead,
    fixedBaselineOverhead: config.fixedOverhead,
    requestedOverhead: Number.isFinite(requestedOverhead) ? requestedOverhead : config.maximumOverhead,
    selectedOverhead: Number(selectedOverhead.toFixed(4)),
    safetyFactor: config.safetyFactor,
    model: 'minimumOverhead + safetyFactor * dropoutRate / (1 - dropoutRate), clamped to configured bounds',
  };
}

const CAAR_CALIBRATION_MODES = Object.freeze(['CURRENT', 'DECODER_AWARE']);
const CAAR_LARGE_PAYLOAD_RESIDUAL_LIMIT = 256;

function normalizeCaarCalibrationMode(mode) {
  if (mode === undefined || mode === null) return 'CURRENT';
  if (typeof mode !== 'string' || !CAAR_CALIBRATION_MODES.includes(mode)) {
    throw new RangeError('CAAR calibration mode must be CURRENT or DECODER_AWARE.');
  }
  return mode;
}

function evaluateCaarRedundancyCandidate({
  name,
  overhead,
  sourceSymbolCount,
  dropoutRate,
}) {
  const encodedSymbolCount = sourceSymbolCount === 0
    ? 0
    : Math.ceil(sourceSymbolCount * (1 + overhead));
  const expectedReceivedSymbols = encodedSymbolCount * (1 - dropoutRate);
  const expectedLossCount = encodedSymbolCount - expectedReceivedSymbols;
  const optimisticResidualVariableLowerBound = sourceSymbolCount === 0
    ? 0
    : Math.max(0, sourceSymbolCount - encodedSymbolCount);
  const minimumFullRankReceivedSymbols = sourceSymbolCount;
  const sufficientExpectedReceivedSymbols =
    expectedReceivedSymbols >= minimumFullRankReceivedSymbols;

  return {
    name,
    redundancyOverhead: Number(overhead.toFixed(4)),
    encodedSymbolCount,
    expectedReceivedSymbols: Number(expectedReceivedSymbols.toFixed(4)),
    expectedLossCount: Number(expectedLossCount.toFixed(4)),
    minimumFullRankReceivedSymbols,
    sufficientExpectedReceivedSymbols,
    optimisticResidualVariableLowerBound,
    decoderMeasured: false,
  };
}

function selectDecoderAwareRedundancy(input = {}) {
  const fileSize = input.fileSize;
  const symbolSize = input.symbolSize ?? 64;
  if (!Number.isSafeInteger(fileSize) || fileSize < 0) {
    throw new RangeError('fileSize must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(symbolSize) || symbolSize < 1 || symbolSize > 4096) {
    throw new RangeError('symbolSize must be an integer from 1 through 4096.');
  }

  const mode = normalizeCaarCalibrationMode(input.calibrationMode);
  if (mode === 'CURRENT') {
    const current = selectAdaptiveRedundancy(input);
    const sourceSymbolCount = fileSize === 0
      ? 0
      : Math.ceil(fileSize / symbolSize);
    const candidate = evaluateCaarRedundancyCandidate({
      name: 'CURRENT',
      overhead: current.selectedOverhead,
      sourceSymbolCount,
      dropoutRate: current.estimatedDropoutRate,
    });
    return {
      mode,
      selectedOverhead: current.selectedOverhead,
      selectedCandidate: 'CURRENT',
      fixedFallbackSelected: false,
      noFeasibleConfiguration: false,
      sourceSymbolCount,
      candidates: [candidate],
      currentSelector: current,
      assumptions: [
        'The existing CAAR formula is the sole candidate.',
        'Expected received symbols assume independent symbol loss.',
        'No recovery probability or guaranteed rank is inferred.',
      ],
    };
  }

  const current = selectAdaptiveRedundancy(input);
  const sourceSymbolCount = fileSize === 0
    ? 0
    : Math.ceil(fileSize / symbolSize);
  const currentCandidate = evaluateCaarRedundancyCandidate({
    name: 'CURRENT',
    overhead: current.selectedOverhead,
    sourceSymbolCount,
    dropoutRate: current.estimatedDropoutRate,
  });
  const fixedCandidate = evaluateCaarRedundancyCandidate({
    name: 'FIXED_FALLBACK',
    overhead: current.fixedBaselineOverhead,
    sourceSymbolCount,
    dropoutRate: current.estimatedDropoutRate,
  });
  const candidates = [currentCandidate, fixedCandidate];

  if (!currentCandidate.sufficientExpectedReceivedSymbols &&
      !fixedCandidate.sufficientExpectedReceivedSymbols) {
    return {
      mode,
      selectedOverhead: null,
      selectedCandidate: 'NONE',
      fixedFallbackSelected: false,
      noFeasibleConfiguration: true,
      sourceSymbolCount,
      candidates,
      currentSelector: current,
      assumptions: [
        'Expected received symbols assume independent symbol loss.',
        'A candidate is structurally infeasible when expected received symbols are below source symbol count.',
        'No recovery probability or guaranteed rank is inferred.',
      ],
    };
  }

  const largePayloadFallback =
    sourceSymbolCount > CAAR_LARGE_PAYLOAD_RESIDUAL_LIMIT &&
    current.selectedOverhead < current.fixedBaselineOverhead &&
    fixedCandidate.sufficientExpectedReceivedSymbols;

  if (largePayloadFallback) {
    return {
      mode,
      selectedOverhead: fixedCandidate.redundancyOverhead,
      selectedCandidate: 'FIXED_FALLBACK',
      fixedFallbackSelected: true,
      noFeasibleConfiguration: false,
      sourceSymbolCount,
      candidates,
      currentSelector: current,
      assumptions: [
        'Expected received symbols assume independent symbol loss.',
        'For payloads above 256 source symbols, fixed redundancy is a conservative fallback when the current candidate uses less redundancy.',
        'This empirical fallback policy is not a theoretical recovery guarantee.',
        'Actual peeling and elimination outcomes remain authoritative.',
      ],
    };
  }

  return {
    mode,
    selectedOverhead: currentCandidate.redundancyOverhead,
    selectedCandidate: 'CURRENT',
    fixedFallbackSelected: false,
    noFeasibleConfiguration: false,
    sourceSymbolCount,
    candidates,
    currentSelector: current,
    assumptions: [
      'Expected received symbols assume independent symbol loss.',
      'A candidate must have at least K expected received symbols for structural feasibility.',
      'For payloads at or below 256 source symbols, the existing CAAR candidate is retained.',
      'No recovery probability or guaranteed rank is inferred.',
    ],
  };
}

module.exports = {
  CHANNEL_CLASSES,
  CAAR_CALIBRATION_MODES,
  normalizeCaarConfiguration,
  normalizeCaarCalibrationMode,
  classifyChannel,
  selectAdaptiveRedundancy,
  evaluateCaarRedundancyCandidate,
  selectDecoderAwareRedundancy,
};
