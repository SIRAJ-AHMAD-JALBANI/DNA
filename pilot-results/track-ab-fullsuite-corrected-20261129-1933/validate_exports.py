import csv
import hashlib
import json
import math
import statistics
from pathlib import Path


ROOT = Path(__file__).resolve().parent
T_CRITICAL_975 = [
    0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262,
    2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093,
    2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045,
    2.042,
]
checks = 0


def require(condition, message):
    global checks
    checks += 1
    if not condition:
        raise AssertionError(message)


def close(actual, expected, tolerance=1e-10):
    if actual is None or expected is None:
        return actual is None and expected is None
    return math.isclose(actual, expected, rel_tol=tolerance, abs_tol=tolerance)


def equal_nested(actual, expected, path):
    require(type(actual) is type(expected), f"{path}: type mismatch")
    if isinstance(expected, dict):
        require(actual.keys() == expected.keys(), f"{path}: object keys differ")
        for key in expected:
            equal_nested(actual[key], expected[key], f"{path}.{key}")
    elif isinstance(expected, list):
        require(len(actual) == len(expected), f"{path}: list length differs")
        for index, (left, right) in enumerate(zip(actual, expected)):
            equal_nested(left, right, f"{path}[{index}]")
    elif isinstance(expected, float):
        require(close(actual, expected), f"{path}: {actual!r} != {expected!r}")
    else:
        require(actual == expected, f"{path}: {actual!r} != {expected!r}")


def check_csv_value(actual, expected, path):
    if expected is None:
        require(actual == "", f"{path}: expected an empty CSV cell, got {actual!r}")
    elif isinstance(expected, bool):
        require(actual == str(expected).lower(), f"{path}: {actual!r} != {expected!r}")
    elif isinstance(expected, (int, float)):
        try:
            number = float(actual)
        except ValueError as error:
            raise AssertionError(f"{path}: expected numeric {expected!r}, got {actual!r}") from error
        require(close(number, float(expected)), f"{path}: {number!r} != {expected!r}")
    else:
        value = actual
        if isinstance(expected, str) and value.startswith('"') and value.endswith('"'):
            try:
                decoded = json.loads(value)
                if isinstance(decoded, str):
                    value = decoded
            except json.JSONDecodeError:
                pass
        require(value == expected, f"{path}: {value!r} != {expected!r}")


def wilson(successes, sample_count):
    if sample_count <= 0:
        return None
    z = 1.959963984540054
    p = successes / sample_count
    z2 = z * z
    denominator = 1 + z2 / sample_count
    center = (p + z2 / (2 * sample_count)) / denominator
    margin = z * math.sqrt(p * (1 - p) / sample_count + z2 / (4 * sample_count**2)) / denominator
    return {
        "lower": max(0, center - margin),
        "upper": min(1, center + margin),
        "confidenceLevel": 0.95,
        "method": "WILSON_SCORE",
    }


def t_critical(df):
    if df < len(T_CRITICAL_975):
        return T_CRITICAL_975[df]
    z = 1.959963984540054
    return (
        z
        + (z**3 + z) / (4 * df)
        + (5 * z**5 + 16 * z**3 + 3 * z) / (96 * df**2)
        + (3 * z**7 + 19 * z**5 + 17 * z**3 - 15 * z) / (384 * df**3)
    )


def continuous(values):
    if not values:
        return {
            "sampleCount": 0, "mean": None, "standardDeviation": None,
            "minimum": None, "maximum": None, "median": None,
            "confidenceInterval95": None,
        }
    mean = math.fsum(values) / len(values)
    deviation = statistics.stdev(values) if len(values) > 1 else None
    margin = t_critical(len(values) - 1) * deviation / math.sqrt(len(values)) if deviation is not None else None
    return {
        "sampleCount": len(values),
        "mean": mean,
        "standardDeviation": deviation,
        "minimum": min(values),
        "maximum": max(values),
        "median": statistics.median(values),
        "confidenceInterval95": None if margin is None else {
            "lower": mean - margin,
            "upper": mean + margin,
            "confidenceLevel": 0.95,
            "method": "STUDENT_T_MEAN",
        },
    }


def compare_wilson(actual, expected, path):
    if expected is None:
        require(actual is None, f"{path}: expected null interval")
        return
    require(actual is not None, f"{path}: missing interval")
    for field in ("lower", "upper", "confidenceLevel"):
        require(close(actual.get(field), expected[field]), f"{path}.{field} differs")
    require(actual.get("method") == expected["method"], f"{path}.method differs")


def seed_from_key(key, used):
    nonce = 0
    while True:
        digest = hashlib.sha256(f"{key}|{nonce}".encode()).digest()
        seed = int.from_bytes(digest[:4], "big") & 0x7FFFFFFF
        if seed not in used:
            used.add(seed)
            return seed
        nonce += 1


def validate_seed_reproduction(evaluation):
    config = evaluation["configuration"]
    used = set()
    expected = {}
    for dataset_id in config["experimentPublicIds"]:
        dataset_hash = next(
            trial["datasetSha256"] for trial in evaluation["trials"]
            if trial["experimentId"] == dataset_id
        )
        for condition in config["conditions"]:
            for trial_index in range(config["trialCount"]):
                paired = "|".join((
                    str(config["masterSeed"]), dataset_hash,
                    condition["conditionKey"], str(trial_index),
                ))
                channel_seed = seed_from_key(f"{paired}|channel", used)
                for method in config["methods"]:
                    algorithm_seed = seed_from_key(
                        f"{paired}|algorithm|{method}", used
                    )
                    expected[(dataset_id, method, condition["conditionKey"], trial_index)] = (
                        channel_seed, algorithm_seed
                    )
    for trial in evaluation["trials"]:
        key = (
            trial["experimentId"], trial["method"],
            trial["conditionKey"], trial["trialIndex"],
        )
        require(key in expected, f"Unexpected trial identity {key}")
        require(
            (trial["channelSeed"], trial["algorithmSeed"]) == expected[key],
            f"Seed reproduction mismatch {key}",
        )
    require(len(expected) == len(evaluation["trials"]), "Seed plan row count differs")


def validate_target(target):
    global checks
    checks_before = checks
    directory = ROOT / target["files"]["fullJson"]
    folder = directory.parent
    payload = json.loads(directory.read_text())
    evaluation = payload["evaluation"]
    summary = payload["summary"]
    dashboard = json.loads((folder / "dashboard-summary.json").read_text())
    aggregate_json = json.loads((folder / "aggregate.json").read_text())
    config_file = folder / "evaluation-config.json"
    if target["kind"] == "legacy-excluded":
        original_dir = ROOT / "legacy-excluded" / target["evaluationPublicId"]
        config_file = original_dir / "evaluation-config-original.json"
    saved_config = json.loads(config_file.read_text())
    persisted_config = json.loads((folder / "persisted-evaluation-config.json").read_text())
    require(evaluation["publicId"] == target["evaluationPublicId"], "Evaluation ID mismatch")
    require(evaluation["status"] == "COMPLETED", "Evaluation is not completed")
    require(evaluation["plannedTrialCount"] == target["plannedTrialCount"], "Planned count mismatch")
    require(evaluation["completedTrialCount"] == target["completedTrialCount"], "Completed count mismatch")
    require(evaluation["failedTrialCount"] == target["failedTrialCount"], "Failed count mismatch")
    require(evaluation["unsupportedCount"] == target["unsupportedCount"], "Unsupported count mismatch")
    require(len(evaluation["trials"]) == evaluation["plannedTrialCount"], "JSON trial-row count mismatch")
    require(evaluation["failedTrialCount"] + evaluation["completedTrialCount"] + evaluation["unsupportedCount"] == evaluation["plannedTrialCount"], "Evaluation accounting does not reconcile")
    require(evaluation["unsupportedCount"] == 0, "Unexpected unsupported trials")
    equal_nested(dashboard["summary"], summary, "dashboard summary")
    equal_nested(aggregate_json["summary"], summary, "aggregate JSON summary")
    require(dashboard["evaluationPublicId"] == evaluation["publicId"], "Dashboard evaluation ID mismatch")
    equal_nested(persisted_config["configuration"], evaluation["configuration"], "persisted config")
    require(persisted_config["workload"]["plannedTrialCount"] == evaluation["plannedTrialCount"], "Persisted workload mismatch")

    dataset_by_id = {dataset["experimentPublicId"]: dataset for dataset in persisted_config["datasets"]}
    require(set(evaluation["configuration"]["experimentPublicIds"]) == set(dataset_by_id), "Dataset manifest IDs differ")
    fixture_config = {item.get("experimentPublicId"): item for item in saved_config.get("datasets", [])}
    for dataset_id, dataset in dataset_by_id.items():
        require(dataset["sizeBytes"].isdigit(), f"Invalid dataset size for {dataset_id}")
        local_path = fixture_config[dataset_id].get("fixturePath") or fixture_config[dataset_id].get("path")
        require(local_path is not None, f"Fixture path missing for {dataset_id}")
        fixture = folder / "fixtures" / Path(local_path).name
        content = fixture.read_bytes()
        require(len(content) == int(dataset["sizeBytes"]), f"Fixture size mismatch {fixture}")
        require(hashlib.sha256(content).hexdigest() == dataset["sha256"], f"Fixture SHA-256 mismatch {fixture}")

    raw_path = folder / "raw-trials.csv"
    with raw_path.open(newline="", encoding="utf-8") as file:
        raw_rows = list(csv.DictReader(file))
    require(len(raw_rows) == len(evaluation["trials"]), "Raw CSV trial-row count mismatch")
    csv_by_key = {}
    for row in raw_rows:
        key = (row["datasetPublicId"], row["method"], row["conditionKey"], int(row["trialIndex"]))
        require(key not in csv_by_key, f"Duplicate CSV trial identity {key}")
        csv_by_key[key] = row
    json_by_key = {}
    for trial in evaluation["trials"]:
        key = (trial["experimentId"], trial["method"], trial["conditionKey"], trial["trialIndex"])
        require(key not in json_by_key, f"Duplicate JSON trial identity {key}")
        json_by_key[key] = trial
    require(csv_by_key.keys() == json_by_key.keys(), "CSV and JSON trial identities differ")

    raw_columns = {
        "evaluationPublicId": evaluation["publicId"],
        "masterSeed": evaluation["configuration"]["masterSeed"],
    }
    attempt_counts = {}
    trial_statuses = {}
    caar_pairs = 0
    for key, trial in json_by_key.items():
        row = csv_by_key[key]
        dataset = dataset_by_id[trial["experimentId"]]
        require(row["evaluationPublicId"] == evaluation["publicId"], f"{key}: CSV evaluation ID mismatch")
        require(row["datasetSha256"] == dataset["sha256"] == trial["datasetSha256"], f"{key}: dataset hash mismatch")
        require(row["masterSeed"] == str(evaluation["configuration"]["masterSeed"]), f"{key}: master seed mismatch")
        for column, value in {
            "channelSeed": trial["channelSeed"],
            "algorithmSeed": trial["algorithmSeed"],
            "attemptCount": trial["attemptCount"],
        }.items():
            check_csv_value(row[column], value, f"{key}.{column}")
        condition = trial["condition"]
        for column, value in {
            "channelType": condition["channelType"],
            "requestedErrorRate": condition["requestedRate"],
            "requestedErrorRatePercent": condition["requestedRatePercent"],
            "status": trial["status"],
            "reasonCode": trial["reasonCode"],
            "reasonMessage": trial["reasonMessage"],
            "originalSha256": trial["originalSha256"],
            "recoveredSha256": trial["recoveredSha256"],
        }.items():
            check_csv_value(row[column], value, f"{key}.{column}")
        expected_algorithm_config = {
            "methods": evaluation["configuration"]["methods"],
            "conditions": evaluation["configuration"]["conditions"],
            "trialCount": evaluation["configuration"]["trialCount"],
            "masterSeed": evaluation["configuration"]["masterSeed"],
            "options": evaluation["configuration"]["options"],
        }
        require(json.loads(row["evaluationAlgorithmConfigurationJson"]) == expected_algorithm_config, f"{key}: algorithm config CSV mismatch")
        require(json.loads(row["evaluationConstraintConfigurationJson"]) == evaluation["configuration"]["constraints"], f"{key}: constraints CSV mismatch")
        require(json.loads(row["trialConfigurationJson"]) == trial["configuration"], f"{key}: trial config CSV mismatch")
        require(json.loads(row["metricsJson"]) == trial["metrics"], f"{key}: nested metrics JSON mismatch")
        require(json.loads(row["detailsJson"]) == trial["details"], f"{key}: nested details JSON mismatch")
        for column, metric_name in {
            "realizedErrorCount": "realizedErrorCount",
            "realizedErrorRate": "realizedErrorRate",
            "substitutionCount": "substitutionCount",
            "insertionCount": "insertionCount",
            "deletionCount": "deletionCount",
            "droppedStrandCount": "droppedStrandCount",
            "droppedNucleotideCount": "droppedNucleotideCount",
            "bitErrorRate": "bitErrorRate",
            "nucleotideErrorRate": "nucleotideErrorRate",
        }.items():
            check_csv_value(row[column], (trial["metrics"] or {}).get(metric_name), f"{key}.{column}")
        check_csv_value(row["startedAt"], trial["startedAt"], f"{key}.startedAt")
        check_csv_value(row["completedAt"], trial["completedAt"], f"{key}.completedAt")
        attempt_counts[str(trial["attemptCount"])] = attempt_counts.get(str(trial["attemptCount"]), 0) + 1
        trial_statuses[trial["status"]] = trial_statuses.get(trial["status"], 0) + 1
        metrics = trial["metrics"]
        if trial["status"] == "COMPLETED":
            require(isinstance(metrics, dict), f"{key}: successful trial has no metrics")
            for name in ("decodeCompletion", "recoverySuccess", "exactFileReconstruction"):
                require(isinstance(metrics.get(name), bool), f"{key}: missing valid {name}")
            if metrics["exactFileReconstruction"]:
                require(trial["originalSha256"] == dataset["sha256"], f"{key}: source hash mismatch")
                require(trial["recoveredSha256"] == trial["originalSha256"], f"{key}: exact recovery hash mismatch")
        if metrics and isinstance(metrics.get("caarAdaptiveRecoverySuccess"), bool) and isinstance(metrics.get("caarFixedRecoverySuccess"), bool):
            caar_pairs += 1

    validate_seed_reproduction(evaluation)
    condition_methods = evaluation["configuration"]["methods"]
    condition_count = len(evaluation["configuration"]["conditions"])
    dataset_count = len(dataset_by_id)
    require(len(summary) == dataset_count * len(condition_methods) * condition_count, "Summary group count mismatch")
    summary_by_key = {
        (item["datasetPublicId"], item["method"], item["conditionKey"]): item
        for item in summary
    }
    trial_groups = {}
    for trial in evaluation["trials"]:
        key = (trial["experimentId"], trial["method"], trial["conditionKey"])
        trial_groups.setdefault(key, []).append(trial)
    for key, group in trial_groups.items():
        item = summary_by_key[key]
        attempted = [t for t in group if t["status"] in ("COMPLETED", "FAILED")]
        unsupported = sum(t["status"] == "UNSUPPORTED" for t in group)
        require(item["plannedTrialCount"] == len(group), f"{key}: summary planned count mismatch")
        require(item["attemptedTrialCount"] == len(attempted), f"{key}: summary attempted count mismatch")
        require(item["unsupportedTrialCount"] == unsupported, f"{key}: unsupported summary mismatch")
        require(item["failedTrialCount"] == sum(t["status"] == "FAILED" for t in group), f"{key}: failed summary mismatch")
        outcomes = [
            ("recoverySuccess", "successfulRecoveryCount", "recoverySuccessRate", "recoverySuccessWilson95"),
            ("exactFileReconstruction", "exactReconstructionCount", "exactReconstructionRate", "exactReconstructionWilson95"),
            ("decodeCompletion", "decodeCompletedCount", "decodeCompletionRate", "decodeCompletionWilson95"),
        ]
        for metric, count_field, rate_field, interval_field in outcomes:
            success_count = sum(t["metrics"] is not None and t["metrics"].get(metric) is True for t in attempted)
            sample_count = len(attempted)
            require(item[count_field] == success_count, f"{key}: {count_field} mismatch")
            expected_rate = success_count / sample_count if sample_count else None
            require(close(item[rate_field], expected_rate), f"{key}: {rate_field} mismatch")
            compare_wilson(item[interval_field], wilson(success_count, sample_count), f"{key}.{interval_field}")
        paired = [
            t for t in attempted
            if isinstance((t["metrics"] or {}).get("caarAdaptiveRecoverySuccess"), bool)
            and isinstance((t["metrics"] or {}).get("caarFixedRecoverySuccess"), bool)
        ]
        require(item["caarPairedTrialCount"] == len(paired), f"{key}: CAAR paired count mismatch")
        for metric, count_field, rate_field, interval_field in [
            ("caarAdaptiveRecoverySuccess", "caarAdaptiveSuccessCount", "caarAdaptiveRecoveryRate", "caarAdaptiveRecoveryWilson95"),
            ("caarFixedRecoverySuccess", "caarFixedSuccessCount", "caarFixedRecoveryRate", "caarFixedRecoveryWilson95"),
        ]:
            successes = sum(t["metrics"][metric] for t in paired)
            require(item[count_field] == successes, f"{key}: {count_field} mismatch")
            expected_rate = successes / len(paired) if paired else None
            require(close(item[rate_field], expected_rate), f"{key}: {rate_field} mismatch")
            compare_wilson(item[interval_field], wilson(successes, len(paired)), f"{key}.{interval_field}")
        for metric_name, actual in item["metrics"].items():
            values = []
            for trial in attempted:
                value = (trial["metrics"] or {}).get(metric_name)
                if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
                    values.append(float(value))
            expected = continuous(values)
            for field in ("sampleCount", "mean", "standardDeviation", "minimum", "maximum", "median"):
                require(
                    actual[field] == expected[field] if field == "sampleCount" else close(actual[field], expected[field]),
                    f"{key}.{metric_name}.{field} mismatch",
                )
            if actual["confidenceInterval95"] is None or expected["confidenceInterval95"] is None:
                require(actual["confidenceInterval95"] is None and expected["confidenceInterval95"] is None, f"{key}.{metric_name} CI null mismatch")
            else:
                compare_wilson(
                    {**actual["confidenceInterval95"], "method": "WILSON_SCORE"},
                    {**expected["confidenceInterval95"], "method": "WILSON_SCORE"},
                    f"{key}.{metric_name}.Student-t CI",
                )

    aggregate_path = folder / "aggregate.csv"
    with aggregate_path.open(newline="", encoding="utf-8") as file:
        aggregate_rows = list(csv.DictReader(file))
    expected_metric_rows = sum(len(item["metrics"]) for item in summary)
    require(len(aggregate_rows) == expected_metric_rows, "Aggregate CSV metric-row count mismatch")
    aggregate_by_key = {}
    for row in aggregate_rows:
        key = (row["datasetPublicId"], row["method"], row["conditionKey"], row["metricName"])
        require(key not in aggregate_by_key, f"Duplicate aggregate row {key}")
        aggregate_by_key[key] = row
    for group_key, item in summary_by_key.items():
        common = {
            "plannedTrialCount": item["plannedTrialCount"],
            "attemptedTrialCount": item["attemptedTrialCount"],
            "failedTrialCount": item["failedTrialCount"],
            "unsupportedTrialCount": item["unsupportedTrialCount"],
            "recoverySuccessCount": item["successfulRecoveryCount"],
            "recoverySuccessSampleCount": item["binaryMetricSampleCounts"]["recoverySuccess"],
            "recoverySuccessRate": item["recoverySuccessRate"],
            "recoverySuccessWilson95Lower": (item["recoverySuccessWilson95"] or {}).get("lower"),
            "recoverySuccessWilson95Upper": (item["recoverySuccessWilson95"] or {}).get("upper"),
            "exactReconstructionSuccessCount": item["exactReconstructionCount"],
            "exactReconstructionSampleCount": item["binaryMetricSampleCounts"]["exactFileReconstruction"],
            "exactReconstructionRate": item["exactReconstructionRate"],
            "exactReconstructionWilson95Lower": (item["exactReconstructionWilson95"] or {}).get("lower"),
            "exactReconstructionWilson95Upper": (item["exactReconstructionWilson95"] or {}).get("upper"),
            "decodeCompletionCount": item["decodeCompletedCount"],
            "decodeCompletionSampleCount": item["binaryMetricSampleCounts"]["decodeCompletion"],
            "decodeCompletionRate": item["decodeCompletionRate"],
            "decodeCompletionWilson95Lower": (item["decodeCompletionWilson95"] or {}).get("lower"),
            "decodeCompletionWilson95Upper": (item["decodeCompletionWilson95"] or {}).get("upper"),
            "caarAdaptiveSuccessCount": item["caarAdaptiveSuccessCount"],
            "caarAdaptiveSampleCount": item["binaryMetricSampleCounts"]["caarAdaptiveRecoverySuccess"],
            "caarAdaptiveSuccessRate": item["caarAdaptiveRecoveryRate"],
            "caarAdaptiveWilson95Lower": (item["caarAdaptiveRecoveryWilson95"] or {}).get("lower"),
            "caarAdaptiveWilson95Upper": (item["caarAdaptiveRecoveryWilson95"] or {}).get("upper"),
            "caarFixedSuccessCount": item["caarFixedSuccessCount"],
            "caarFixedSampleCount": item["binaryMetricSampleCounts"]["caarFixedRecoverySuccess"],
            "caarFixedSuccessRate": item["caarFixedRecoveryRate"],
            "caarFixedWilson95Lower": (item["caarFixedRecoveryWilson95"] or {}).get("lower"),
            "caarFixedWilson95Upper": (item["caarFixedRecoveryWilson95"] or {}).get("upper"),
            "caarPairedTrialCount": item["caarPairedTrialCount"],
            "realizedErrorCountMean": item["metrics"]["realizedErrorCount"]["mean"],
            "realizedErrorCountSampleCount": item["metrics"]["realizedErrorCount"]["sampleCount"],
            "realizedErrorRateMean": item["metrics"]["realizedErrorRate"]["mean"],
            "realizedErrorRateSampleCount": item["metrics"]["realizedErrorRate"]["sampleCount"],
            "caarFixedRealizedErrorCountMean": item["metrics"]["caarFixedRealizedErrorCount"]["mean"],
            "caarFixedRealizedErrorCountSampleCount": item["metrics"]["caarFixedRealizedErrorCount"]["sampleCount"],
            "caarFixedRealizedErrorRateMean": item["metrics"]["caarFixedRealizedErrorRate"]["mean"],
            "caarFixedRealizedErrorRateSampleCount": item["metrics"]["caarFixedRealizedErrorRate"]["sampleCount"],
        }
        for metric_name, metric in item["metrics"].items():
            row_key = (*group_key, metric_name)
            require(row_key in aggregate_by_key, f"Missing aggregate metric row {row_key}")
            row = aggregate_by_key[row_key]
            for field, value in common.items():
                check_csv_value(row[field], value, f"{row_key}.{field}")
            for field in ("sampleCount", "mean", "standardDeviation", "minimum", "maximum", "median"):
                check_csv_value(row[{
                    "sampleCount": "metricSampleCount",
                    "standardDeviation": "standardDeviation",
                }.get(field, field)], metric[field], f"{row_key}.{field}")
            ci = metric["confidenceInterval95"]
            check_csv_value(row["confidenceInterval95Lower"], ci["lower"] if ci else None, f"{row_key}.CI lower")
            check_csv_value(row["confidenceInterval95Upper"], ci["upper"] if ci else None, f"{row_key}.CI upper")

    memory_note = "Process-wide heap/RSS deltas, not trial-local allocation or peak memory; GC and concurrent workers can affect them."
    attempts_values = set(attempt_counts)
    return {
        "evaluationPublicId": evaluation["publicId"],
        "track": target["track"],
        "kind": target["kind"],
        "status": evaluation["status"],
        "plannedTrialCount": evaluation["plannedTrialCount"],
        "persistedTrialRows": len(evaluation["trials"]),
        "trialStatusCounts": trial_statuses,
        "completedTrialCount": evaluation["completedTrialCount"],
        "failedTrialCount": evaluation["failedTrialCount"],
        "unsupportedCount": evaluation["unsupportedCount"],
        "datasetHashes": {key: value["sha256"] for key, value in dataset_by_id.items()},
        "methods": evaluation["configuration"]["methods"],
        "conditions": evaluation["configuration"]["conditions"],
        "masterSeed": evaluation["configuration"]["masterSeed"],
        "deterministicallyReproducedSeeds": len(evaluation["trials"]),
        "attemptCounts": attempt_counts,
        "CAARPairedTrialCount": caar_pairs,
        "summaryGroups": len(summary),
        "rawCsvRows": len(raw_rows),
        "aggregateCsvMetricRows": len(aggregate_rows),
        "independentChecksPassed": checks - checks_before,
        "memoryMetricSemantics": memory_note,
        "checksPassed": checks - checks_before,
    }


manifest = json.loads((ROOT / "export-manifest.json").read_text())
results = []
for target in manifest["evaluations"]:
    results.append(validate_target(target))

result = {
    "validatedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
    "evaluationCount": len(results),
    "correctedEvaluationCount": sum(item["kind"] == "corrected" for item in results),
    "legacyExcludedEvaluationCount": sum(item["kind"] == "legacy-excluded" for item in results),
    "plannedTrialCount": sum(item["plannedTrialCount"] for item in results),
    "completedTrialCount": sum(item["completedTrialCount"] for item in results),
    "failedTrialCount": sum(item["failedTrialCount"] for item in results),
    "unsupportedTrialCount": sum(item["unsupportedCount"] for item in results),
    "checksPassed": checks,
    "memoryMetricSemantics": "Trial heap/RSS values are process-wide deltas, not trial-local allocations or peak memory.",
    "evaluations": results,
}
output = ROOT / "global-validation-summary.json"
with output.open("w", encoding="utf-8") as file:
    json.dump(result, file, indent=2)
    file.write("\n")
for item in results:
    target = next(t for t in manifest["evaluations"] if t["evaluationPublicId"] == item["evaluationPublicId"])
    summary_path = ROOT / target["files"]["fullJson"]
    validation_path = summary_path.parent / "validation-summary.json"
    with validation_path.open("w", encoding="utf-8") as file:
        json.dump(item, file, indent=2)
        file.write("\n")
print(json.dumps({
    "evaluations": len(results),
    "corrected": result["correctedEvaluationCount"],
    "legacyExcluded": result["legacyExcludedEvaluationCount"],
    "planned": result["plannedTrialCount"],
    "completed": result["completedTrialCount"],
    "failed": result["failedTrialCount"],
    "unsupported": result["unsupportedTrialCount"],
    "checksPassed": checks,
    "output": str(output),
}, indent=2))
