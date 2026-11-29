function buildPerformanceMetrics(result) {
  const metrics = [
    { metricName: 'ENCODING_TIME', value: result.encodingTimeMs, unit: 'ms' },
    { metricName: 'CHANNEL_SIMULATION_TIME', value: result.simulationTimeMs, unit: 'ms' },
    { metricName: 'DECODING_TIME', value: result.decodingTimeMs, unit: 'ms' },
    { metricName: 'ENCODED_SYMBOL_SIZE', value: result.encodedByteLength, unit: 'bytes' },
    { metricName: 'ENCODED_DNA_LENGTH', value: result.encodedNucleotideCount, unit: 'nucleotides' },
    { metricName: 'STORAGE_OVERHEAD', value: result.storageOverhead, unit: 'ratio' },
    { metricName: 'RECOVERY_SUCCESS_RATE', value: result.success ? 1 : 0, unit: 'fraction' },
    { metricName: 'FILE_INTEGRITY_VERIFIED', value: result.success ? 1 : 0, unit: 'boolean-as-fraction' },
  ];
  if (Number.isFinite(result.statistics.bitErrorRate)) {
    metrics.push({ metricName: 'BIT_ERROR_RATE', value: result.statistics.bitErrorRate, unit: 'fraction' });
  }
  if (Number.isFinite(result.statistics.nucleotideErrorRate)) {
    metrics.push({
      metricName: 'NUCLEOTIDE_ERROR_RATE',
      value: result.statistics.nucleotideErrorRate,
      unit: 'fraction',
    });
  }
  if (Number.isFinite(result.statistics.recoveredSymbolCount) &&
      Number.isFinite(result.statistics.sourceSymbolCount)) {
    metrics.push({
      metricName: 'SOURCE_SYMBOL_RECOVERY_RATE',
      value: result.statistics.sourceSymbolCount === 0
        ? 1
        : result.statistics.recoveredSymbolCount / result.statistics.sourceSymbolCount,
      unit: 'fraction',
    });
  }
  if (result.algorithmName === 'CAAR_ADAPTIVE_REDUNDANCY') {
    metrics.push(
      {
        metricName: 'FIXED_BASELINE_RECOVERY_SUCCESS',
        value: result.statistics.fixedBaselineRun.success ? 1 : 0,
        unit: 'boolean-as-fraction',
      },
      {
        metricName: 'FIXED_BASELINE_STORAGE_OVERHEAD',
        value: result.statistics.fixedBaselineRun.storageOverhead,
        unit: 'ratio',
      },
    );
  }
  return metrics.map((metric) => ({
    ...metric,
    details: {
      algorithmName: result.algorithmName,
      singleTrial: true,
    },
  }));
}

module.exports = { buildPerformanceMetrics };
