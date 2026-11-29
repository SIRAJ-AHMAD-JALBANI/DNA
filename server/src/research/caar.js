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

module.exports = {
  CHANNEL_CLASSES,
  normalizeCaarConfiguration,
  classifyChannel,
  selectAdaptiveRedundancy,
};
