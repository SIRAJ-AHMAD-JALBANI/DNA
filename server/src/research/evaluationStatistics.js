const crypto = require('crypto');
const { createSeededRandom } = require('./simulation');

const METRIC_NAMES = Object.freeze([
  'decodeCompletion',
  'recoverySuccess',
  'exactFileReconstruction',
  'requestedErrorRate',
  'bitErrorRate',
  'bitErasureRate',
  'nucleotideErrorRate',
  'realizedErrorCount',
  'substitutionCount',
  'insertionCount',
  'deletionCount',
  'droppedStrandCount',
  'droppedNucleotideCount',
  'inputNucleotideCount',
  'outputNucleotideCount',
  'encodedNucleotideCount',
  'encodedPayloadByteCount',
  'originalByteCount',
  'gcApplicableStrandCount',
  'gcCompliantStrandCount',
  'homopolymerCompliantStrandCount',
  'encodedStrandCount',
  'caarFixedEncodedStrandCount',
  'dnaBitEquivalentStorageOverheadPercent',
  'nucleotideExpansionFactor',
  'redundancyOverheadPercent',
  'gcCompliancePercent',
  'homopolymerCompliancePercent',
  'encodingTimeMs',
  'decodingTimeMs',
  'recoveryTimeMs',
  'heapUsedDeltaBytes',
  'rssDeltaBytes',
  'realizedErrorRate',
  'caarAdaptiveRecoverySuccess',
  'caarFixedRecoverySuccess',
  'caarAdaptiveDnaBitEquivalentStorageOverheadPercent',
  'caarFixedDnaBitEquivalentStorageOverheadPercent',
  'caarAdaptiveRedundancyOverheadPercent',
  'caarFixedRedundancyOverheadPercent',
  'caarRecoveryDifference',
  'caarStorageOverheadDifferencePercent',
  'caarRedundancyOverheadDifferencePercent',
  'caarAdaptiveGcCompliancePercent',
  'caarFixedGcCompliancePercent',
  'caarAdaptiveHomopolymerCompliancePercent',
  'caarFixedHomopolymerCompliancePercent',
  'caarSelectedAdaptiveOverhead',
  'caarFixedRealizedErrorRate',
  'caarFixedRealizedErrorCount',
  'caarFixedInputNucleotideCount',
  'caarFixedOutputNucleotideCount',
  'caarFixedDroppedStrandCount',
  'caarFixedDroppedNucleotideCount',
  'caarFixedNucleotideErrorRate',
  'fixedBaselineOverhead',
  'processWideHeapUsedDeltaBytes',
  'processWideRssDeltaBytes',
  'heapUsedDeltaBytes',
  'rssDeltaBytes',
]);

const BINARY_METRICS = Object.freeze([
  'recoverySuccess',
  'exactFileReconstruction',
  'decodeCompletion',
  'caarAdaptiveRecoverySuccess',
  'caarFixedRecoverySuccess',
]);

const T_CRITICAL_975 = Object.freeze([
  0,
  12.706,
  4.303,
  3.182,
  2.776,
  2.571,
  2.447,
  2.365,
  2.306,
  2.262,
  2.228,
  2.201,
  2.179,
  2.160,
  2.145,
  2.131,
  2.120,
  2.110,
  2.101,
  2.093,
  2.086,
  2.080,
  2.074,
  2.069,
  2.064,
  2.060,
  2.056,
  2.052,
  2.048,
  2.045,
  2.042,
]);

function wilsonInterval(successes, sampleCount, confidenceZ = 1.959963984540054) {
  if (!Number.isSafeInteger(successes) ||
      !Number.isSafeInteger(sampleCount) ||
      sampleCount <= 0 ||
      successes < 0 ||
      successes > sampleCount) {
    return null;
  }
  const proportion = successes / sampleCount;
  const zSquared = confidenceZ ** 2;
  const denominator = 1 + zSquared / sampleCount;
  const center = (proportion + zSquared / (2 * sampleCount)) / denominator;
  const margin = confidenceZ *
    Math.sqrt((proportion * (1 - proportion) / sampleCount) +
      (zSquared / (4 * sampleCount ** 2))) / denominator;
  return {
    lower: Math.max(0, center - margin),
    upper: Math.min(1, center + margin),
    confidenceLevel: 0.95,
    method: 'WILSON_SCORE',
  };
}

function studentTCritical95(degreesOfFreedom) {
  if (!Number.isSafeInteger(degreesOfFreedom) || degreesOfFreedom < 1) return null;
  if (degreesOfFreedom < T_CRITICAL_975.length) return T_CRITICAL_975[degreesOfFreedom];

  const z = 1.959963984540054;
  const df = degreesOfFreedom;
  return z +
    ((z ** 3 + z) / (4 * df)) +
    ((5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2)) +
    ((3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * df ** 3));
}

function median(sortedValues) {
  const middle = Math.floor(sortedValues.length / 2);
  return sortedValues.length % 2 === 0
    ? (sortedValues[middle - 1] + sortedValues[middle]) / 2
    : sortedValues[middle];
}

function summarizeContinuous(values) {
  const observed = values.filter((value) => typeof value === 'number' && Number.isFinite(value));
  if (observed.length === 0) {
    return {
      sampleCount: 0,
      mean: null,
      standardDeviation: null,
      minimum: null,
      maximum: null,
      median: null,
      confidenceInterval95: null,
    };
  }

  const mean = observed.reduce((sum, value) => sum + value, 0) / observed.length;
  const sorted = [...observed].sort((left, right) => left - right);
  const standardDeviation = observed.length < 2
    ? null
    : Math.sqrt(observed.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / (observed.length - 1));
  const critical = observed.length < 2 ? null : studentTCritical95(observed.length - 1);
  const margin = critical === null ? null : critical * standardDeviation / Math.sqrt(observed.length);

  return {
    sampleCount: observed.length,
    mean,
    standardDeviation,
    minimum: sorted[0],
    maximum: sorted[sorted.length - 1],
    median: median(sorted),
    confidenceInterval95: margin === null
      ? null
      : {
        lower: mean - margin,
        upper: mean + margin,
        confidenceLevel: 0.95,
        method: 'STUDENT_T_MEAN',
      },
  };
}

function summarizePairedBinaryDifference(values) {
  const observed = values.filter((value) => typeof value === 'number' && Number.isFinite(value));
  if (observed.length === 0) {
    return {
      sampleCount: 0,
      mean: null,
      standardDeviation: null,
      minimum: null,
      maximum: null,
      median: null,
      confidenceInterval95: null,
      confidenceInterval95Status: 'NOT_ESTIMATED_PAIRED_BINARY',
    };
  }

  const mean = observed.reduce((sum, value) => sum + value, 0) / observed.length;
  const sorted = [...observed].sort((left, right) => left - right);
  const standardDeviation = observed.length < 2
    ? null
    : Math.sqrt(observed.reduce((sum, value) => sum + ((value - mean) ** 2), 0) /
      (observed.length - 1));
  return {
    sampleCount: observed.length,
    mean,
    standardDeviation,
    minimum: sorted[0],
    maximum: sorted[sorted.length - 1],
    median: median(sorted),
    confidenceInterval95: null,
    confidenceInterval95Status: 'NOT_ESTIMATED_PAIRED_BINARY',
  };
}

function deriveSummarySeed(key) {
  return crypto.createHash('sha256').update(String(key)).digest().readUInt32BE(0) & 0x7fffffff;
}

function summarizeEvaluationTrials(trials) {
  if (!Array.isArray(trials)) throw new TypeError('Evaluation trials must be an array.');

  const groups = new Map();
  for (const trial of trials) {
    const key = [
      trial.experimentId,
      trial.method,
      trial.conditionKey,
    ].join(':');
    const group = groups.get(key) || {
      experimentId: trial.experimentId,
      datasetPublicId: trial.datasetPublicId ?? null,
      datasetSizeBytes: trial.datasetSizeBytes ?? null,
      method: trial.method,
      conditionKey: trial.conditionKey,
      condition: trial.condition ?? null,
      trials: [],
    };
    group.trials.push(trial);
    groups.set(key, group);
  }

  const summaries = [...groups.values()].map((group) => {
    const attempted = group.trials.filter((trial) =>
      trial.status === 'COMPLETED' || trial.status === 'FAILED');
    const unsupportedCount = group.trials.filter((trial) => trial.status === 'UNSUPPORTED').length;
    const successfulCount = attempted.filter((trial) => trial.metrics?.recoverySuccess === true).length;
    const exactCount = attempted.filter((trial) => trial.metrics?.exactFileReconstruction === true).length;
    const decodeCompletedCount = attempted.filter((trial) => trial.metrics?.decodeCompletion === true).length;
    const pairedCaarTrials = attempted.filter((trial) =>
      typeof trial.metrics?.caarAdaptiveRecoverySuccess === 'boolean' &&
      typeof trial.metrics?.caarFixedRecoverySuccess === 'boolean');
    const pairedDifferences = pairedCaarTrials.map((trial) =>
      Number(trial.metrics.caarAdaptiveRecoverySuccess) -
      Number(trial.metrics.caarFixedRecoverySuccess));
    const caarAdaptiveOnlySuccessCount = pairedCaarTrials.filter((trial) =>
      trial.metrics.caarAdaptiveRecoverySuccess && !trial.metrics.caarFixedRecoverySuccess).length;
    const caarFixedOnlySuccessCount = pairedCaarTrials.filter((trial) =>
      !trial.metrics.caarAdaptiveRecoverySuccess && trial.metrics.caarFixedRecoverySuccess).length;
    const caarBothSuccessCount = pairedCaarTrials.filter((trial) =>
      trial.metrics.caarAdaptiveRecoverySuccess && trial.metrics.caarFixedRecoverySuccess).length;
    const caarBothFailedCount = pairedCaarTrials.filter((trial) =>
      !trial.metrics.caarAdaptiveRecoverySuccess && !trial.metrics.caarFixedRecoverySuccess).length;
    const pairedDifferenceSummary = summarizePairedBinaryDifference(pairedDifferences);
    const metrics = {};

    for (const metricName of METRIC_NAMES) {
      if (BINARY_METRICS.includes(metricName)) continue;
      metrics[metricName] = metricName === 'caarRecoveryDifference'
        ? pairedDifferenceSummary
        : summarizeContinuous(
          attempted.map((trial) => trial.metrics?.[metricName] ?? null),
        );
    }

    const metricSampleCounts = Object.fromEntries(
      Object.entries(metrics).map(([name, summary]) => [name, summary.sampleCount]),
    );
    const caarAdaptiveSuccessCount = pairedCaarTrials.filter((trial) =>
      trial.metrics.caarAdaptiveRecoverySuccess).length;
    const caarFixedSuccessCount = pairedCaarTrials.filter((trial) =>
      trial.metrics.caarFixedRecoverySuccess).length;

    return {
      experimentId: group.experimentId,
      datasetPublicId: group.datasetPublicId,
      datasetSizeBytes: group.datasetSizeBytes,
      method: group.method,
      conditionKey: group.conditionKey,
      condition: group.condition,
      plannedTrialCount: group.trials.length,
      attemptedTrialCount: attempted.length,
      failedTrialCount: group.trials.filter((trial) => trial.status === 'FAILED').length,
      unsupportedTrialCount: unsupportedCount,
      successfulRecoveryCount: successfulCount,
      exactReconstructionCount: exactCount,
      decodeCompletedCount,
      recoverySuccessRate: attempted.length === 0 ? null : successfulCount / attempted.length,
      recoverySuccessWilson95: wilsonInterval(successfulCount, attempted.length),
      exactReconstructionRate: attempted.length === 0 ? null : exactCount / attempted.length,
      exactReconstructionWilson95: wilsonInterval(exactCount, attempted.length),
      decodeCompletionRate: attempted.length === 0 ? null : decodeCompletedCount / attempted.length,
      decodeCompletionWilson95: wilsonInterval(decodeCompletedCount, attempted.length),
      metricSampleCounts,
      binaryMetricSampleCounts: {
        recoverySuccess: attempted.length,
        exactFileReconstruction: attempted.length,
        decodeCompletion: attempted.length,
        caarAdaptiveRecoverySuccess: pairedCaarTrials.length,
        caarFixedRecoverySuccess: pairedCaarTrials.length,
      },
      caarAdaptiveSuccessCount,
      caarAdaptiveRecoveryRate: pairedCaarTrials.length === 0
        ? null
        : caarAdaptiveSuccessCount / pairedCaarTrials.length,
      caarAdaptiveRecoveryWilson95: wilsonInterval(
        caarAdaptiveSuccessCount,
        pairedCaarTrials.length,
      ),
      caarFixedSuccessCount,
      caarFixedRecoveryRate: pairedCaarTrials.length === 0
        ? null
        : caarFixedSuccessCount / pairedCaarTrials.length,
      caarFixedRecoveryWilson95: wilsonInterval(
        caarFixedSuccessCount,
        pairedCaarTrials.length,
      ),
      caarAdaptiveOnlySuccessCount,
      caarFixedOnlySuccessCount,
      caarBothSuccessCount,
      caarBothFailedCount,
      caarPairedSuccessRateDifference: pairedDifferenceSummary.mean,
      caarPairedSuccessRateDifferenceConfidenceInterval95: null,
      caarPairedSuccessRateDifferenceIntervalStatus: 'NOT_ESTIMATED_PAIRED_BINARY',
      metrics,
      caarPairedTrialCount: pairedCaarTrials.length,
      caarRecoveryDifference: pairedDifferenceSummary,
      caarStorageOverheadDifferencePercent: summarizeContinuous(
        pairedCaarTrials.map((trial) => trial.metrics.caarStorageOverheadDifferencePercent),
      ),
      caarRedundancyOverheadDifferencePercent: summarizeContinuous(
        pairedCaarTrials.map((trial) => trial.metrics.caarRedundancyOverheadDifferencePercent),
      ),
    };
  });

  return summaries.sort((left, right) =>
    left.experimentId - right.experimentId ||
    left.method.localeCompare(right.method) ||
    left.conditionKey.localeCompare(right.conditionKey));
}

module.exports = {
  METRIC_NAMES,
  BINARY_METRICS,
  wilsonInterval,
  studentTCritical95,
  summarizeContinuous,
  summarizePairedBinaryDifference,
  summarizeEvaluationTrials,
  deriveSummarySeed,
};
