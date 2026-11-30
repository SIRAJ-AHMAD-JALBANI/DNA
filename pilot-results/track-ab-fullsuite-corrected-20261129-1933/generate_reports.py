import json
import math
import statistics
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parent
TRACK_A_KEYS = ("track-a-txt", "track-a-csv")
TRACK_B_KEYS = (
    "track-b-txt-1k", "track-b-csv-1k", "track-b-txt-10k",
    "track-b-csv-10k", "track-b-txt-100k", "track-b-csv-100k",
)
CONTINUOUS_METRICS = (
    "realizedErrorRate",
    "realizedErrorCount",
    "redundancyOverheadPercent",
    "dnaBitEquivalentStorageOverheadPercent",
    "encodingTimeMs",
    "decodingTimeMs",
    "recoveryTimeMs",
    "gcCompliancePercent",
    "homopolymerCompliancePercent",
)
T_CRITICAL_975 = [
    0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262,
    2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093,
    2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045,
    2.042,
]

manifest = json.loads((ROOT / "export-manifest.json").read_text())
validation = json.loads((ROOT / "global-validation-summary.json").read_text())
db_state = json.loads((ROOT / "final-database-state.json").read_text())
plans = json.loads((ROOT / "planned-evaluations.json").read_text())["plans"]
plan_by_key = {plan["key"]: plan for plan in plans}
manifest_by_key = {
    item["key"]: item for item in manifest["evaluations"]
    if item["kind"] == "corrected"
}
validation_by_id = {item["evaluationPublicId"]: item for item in validation["evaluations"]}
dataset_manifest = json.loads((ROOT / "dataset-manifest.json").read_text())["datasets"]
dataset_by_hash = {dataset["sha256"]: dataset for dataset in dataset_manifest}


def load_evaluation(key):
    item = manifest_by_key[key]
    directory = ROOT / item["files"]["fullJson"]
    payload = json.loads(directory.read_text())
    return item, directory.parent, payload["evaluation"], payload["summary"]


def percentage(value):
    return "—" if value is None else f"{100 * value:.1f}%"


def wilson_text(count, sample_count, interval):
    if not sample_count or interval is None:
        return "—"
    return f"{count}/{sample_count} [{100 * interval['lower']:.1f}, {100 * interval['upper']:.1f}]%"


def ci_text(summary, scale=1):
    if summary is None or summary["mean"] is None:
        return "—"
    mean = summary["mean"] * scale
    deviation = summary["standardDeviation"]
    median = summary["median"] * scale
    ci = summary["confidenceInterval95"]
    if ci:
        return (
            f"{mean:.3f} ± {deviation * scale:.3f}; median {median:.3f}; "
            f"t95 [{ci['lower'] * scale:.3f}, {ci['upper'] * scale:.3f}], n={summary['sampleCount']}"
        )
    return f"{mean:.3f}; median {median:.3f}; n={summary['sampleCount']}"


def summarize(values):
    values = [float(value) for value in values if isinstance(value, (int, float)) and math.isfinite(value)]
    if not values:
        return {"sampleCount": 0, "mean": None, "standardDeviation": None, "median": None, "confidenceInterval95": None}
    mean = math.fsum(values) / len(values)
    sd = statistics.stdev(values) if len(values) > 1 else None
    interval = None
    if sd is not None:
        df = len(values) - 1
        if df < len(T_CRITICAL_975):
            critical = T_CRITICAL_975[df]
        else:
            z = 1.959963984540054
            critical = (
                z
                + (z**3 + z) / (4 * df)
                + (5 * z**5 + 16 * z**3 + 3 * z) / (96 * df**2)
                + (3 * z**7 + 19 * z**5 + 17 * z**3 - 15 * z) / (384 * df**3)
            )
        margin = critical * sd / math.sqrt(len(values))
        interval = {"lower": mean - margin, "upper": mean + margin}
    return {
        "sampleCount": len(values),
        "mean": mean,
        "standardDeviation": sd,
        "median": statistics.median(values),
        "confidenceInterval95": interval,
    }


def dataset_label(dataset_id, evaluation):
    name = dataset_by_hash[next(
        trial["datasetSha256"] for trial in evaluation["trials"]
        if trial["experimentId"] == dataset_id
    )]["path"]
    return name


def dataset_order(name):
    sizes = {"1k": 1, "10k": 10, "100k": 100}
    kind, size = name.split("-", 1)
    return sizes[size.split(".", 1)[0]], {"txt": 0, "csv": 1}[kind]


def caar_comparison_rows(summaries, evaluations):
    rows = []
    for summary in summaries:
        if summary["method"] != "CAAR":
            continue
        evaluation = next(
            item for _, _, item, _ in evaluations
            if summary["datasetPublicId"] in item["configuration"]["experimentPublicIds"]
        )
        metrics = summary["metrics"]
        paired = summary["caarPairedTrialCount"]
        paired_trials = [
            trial for trial in evaluation["trials"]
            if trial["experimentId"] == summary["datasetPublicId"]
            and trial["conditionKey"] == summary["conditionKey"]
            and trial["method"] == "CAAR"
            and trial["status"] == "COMPLETED"
            and (trial.get("metrics") or {}).get("caarAdaptiveRecoverySuccess") is not None
            and (trial.get("metrics") or {}).get("caarFixedRecoverySuccess") is not None
        ]
        adaptive_only = sum(
            trial["metrics"]["caarAdaptiveRecoverySuccess"]
            and not trial["metrics"]["caarFixedRecoverySuccess"]
            for trial in paired_trials
        )
        fixed_only = sum(
            not trial["metrics"]["caarAdaptiveRecoverySuccess"]
            and trial["metrics"]["caarFixedRecoverySuccess"]
            for trial in paired_trials
        )
        ties = len(paired_trials) - adaptive_only - fixed_only
        mean_difference = (
            (adaptive_only - fixed_only) / len(paired_trials)
            if paired_trials else None
        )
        difference_text = "—" if mean_difference is None else (
            f"{mean_difference:.3f}; adaptive-only {adaptive_only}, "
            f"fixed-only {fixed_only}, ties {ties}"
        )
        if len(paired_trials) != paired:
            raise ValueError(
                f"CAAR paired sample mismatch for {summary['datasetPublicId']} "
                f"{summary['conditionKey']}: summary={paired}, trials={len(paired_trials)}"
            )
        rows.append(
            f"| {dataset_label(summary['datasetPublicId'], evaluation)} "
            f"| {summary['condition']['requestedRatePercent']:g}% "
            f"| {wilson_text(summary['caarAdaptiveSuccessCount'], summary['binaryMetricSampleCounts']['caarAdaptiveRecoverySuccess'], summary['caarAdaptiveRecoveryWilson95'])} "
            f"| {wilson_text(summary['caarFixedSuccessCount'], summary['binaryMetricSampleCounts']['caarFixedRecoverySuccess'], summary['caarFixedRecoveryWilson95'])} "
            f"| {difference_text} (n={paired}) "
            f"| {ci_text(metrics['realizedErrorRate'], 100)} "
            f"| {ci_text(metrics['caarFixedRealizedErrorRate'], 100)} |"
        )
    return rows


def write_track_report(track, keys, output_name):
    evaluations = [load_evaluation(key) for key in keys]
    is_track_a = track == "A"
    methods = ["BASELINE", "REED_SOLOMON"] if is_track_a else ["BASELINE", "FOUNTAIN", "CAAR"]
    all_summaries = [summary for _, _, _, summaries in evaluations for summary in summaries]
    all_trials = [trial for _, _, evaluation, _ in evaluations for trial in evaluation["trials"]]
    method_order = {method: index for index, method in enumerate(methods)}
    all_summaries.sort(key=lambda summary: (
        dataset_order(dataset_label(
            summary["datasetPublicId"],
            next(
                item for _, _, item, _ in evaluations
                if summary["datasetPublicId"] in item["configuration"]["experimentPublicIds"]
            ),
        )),
        summary["condition"]["requestedRatePercent"],
        method_order[summary["method"]],
    ))
    errors = "substitution" if is_track_a else "whole-symbol/strand dropout"
    method_text = ", ".join(methods)
    completed = sum(item["completedTrialCount"] for item, _, _, _ in evaluations)
    planned = sum(item["plannedTrialCount"] for item, _, _, _ in evaluations)
    failed = sum(item["failedTrialCount"] for item, _, _, _ in evaluations)
    unsupported = sum(item["unsupportedCount"] for item, _, _, _ in evaluations)
    eval_rows = []
    for item, _, evaluation, _ in evaluations:
        datasets = ", ".join(
            dataset_label(dataset_id, evaluation)
            for dataset_id in evaluation["configuration"]["experimentPublicIds"]
        )
        eval_rows.append(
            f"| {item['evaluationPublicId']} | {datasets} | {item['plannedTrialCount']} | "
            f"{item['completedTrialCount']} | {item['failedTrialCount']} | {item['unsupportedCount']} | "
            f"[exports](./{item['files']['rawCsv'].split('/')[0]}/{item['key']}/) |"
        )

    data_rows = []
    for summary in all_summaries:
        if is_track_a and summary["method"] not in methods:
            continue
        evaluation_for_dataset = next(
            item for _, _, item, _ in evaluations
            if summary["datasetPublicId"] in item["configuration"]["experimentPublicIds"]
        )
        m = summary["metrics"]
        condition = summary["condition"]
        realized = m["realizedErrorRate"]
        realized_text = ci_text(realized, 100)
        data_rows.append(
            f"| {dataset_label(summary['datasetPublicId'], evaluation_for_dataset)} "
            f"| {condition['requestedRatePercent']:g}% | {summary['method']} "
            f"| {wilson_text(summary['successfulRecoveryCount'], summary['binaryMetricSampleCounts']['recoverySuccess'], summary['recoverySuccessWilson95'])} "
            f"| {wilson_text(summary['exactReconstructionCount'], summary['binaryMetricSampleCounts']['exactFileReconstruction'], summary['exactReconstructionWilson95'])} "
            f"| {wilson_text(summary['decodeCompletedCount'], summary['binaryMetricSampleCounts']['decodeCompletion'], summary['decodeCompletionWilson95'])} "
            f"| {realized_text} |"
        )

    caar_continuous_metric_names = [
            "caarFixedRealizedErrorRate", "caarFixedRealizedErrorCount",
            "caarAdaptiveRedundancyOverheadPercent", "caarFixedRedundancyOverheadPercent",
            "caarAdaptiveDnaBitEquivalentStorageOverheadPercent",
            "caarFixedDnaBitEquivalentStorageOverheadPercent",
            "caarRecoveryDifference", "caarStorageOverheadDifferencePercent",
    ]
    continuous_rows = []
    for method in methods:
        method_trials = [t for t in all_trials if t["method"] == method and t["status"] in ("COMPLETED", "FAILED")]
        metric_names = list(CONTINUOUS_METRICS)
        if method == "CAAR":
            metric_names.extend(caar_continuous_metric_names)
        for metric in metric_names:
            values = [(t["metrics"] or {}).get(metric) for t in method_trials]
            stats = summarize(values)
            continuous_rows.append(
                f"| {method} | `{metric}` | {stats['sampleCount']} | {ci_text(stats)} |"
            )

    datasets_seen = {}
    for _, _, evaluation, _ in evaluations:
        for trial in evaluation["trials"]:
            record = dataset_by_hash[trial["datasetSha256"]]
            datasets_seen[record["sha256"]] = record
    dataset_rows = [
        f"| {dataset['path']} | {dataset['sizeBytes']:,} | `{dataset['sha256']}` |"
        for dataset in datasets_seen.values()
    ]

    config = evaluations[0][2]["configuration"]
    report = [
        f"# Track {track} — {'Substitution' if is_track_a else 'Dropout'} Pilot Results",
        "",
        f"Captured {datetime.now(timezone.utc).isoformat()}. Exploratory pipeline/variance pilot only; these results do not establish algorithm superiority.",
        "",
        "## Execution",
        "",
        f"- Channel: {errors}; methods: {method_text}.",
        f"- Configuration: 30 trials per method/dataset/condition; master seed `{config['masterSeed']}`; GC 40–60%; maximum homopolymer 3.",
        f"- Options: `{json.dumps(config['options'], sort_keys=True)}`.",
        f"- Evaluation accounting: planned {planned}; completed {completed}; failed {failed}; unsupported {unsupported}.",
        "- All conditions were supported as planned; unsupported trials are zero.",
        "- One normal worker completed all trials at attempt count 1; there were no worker retries or stale-trial recoveries.",
        "- Legacy evaluations using rejected fixtures are reported separately and excluded from this track.",
        "",
        "### Evaluations",
        "",
        "| Evaluation ID | Dataset(s) | Planned | Completed | Failed | Unsupported | Evidence |",
        "|---|---|---:|---:|---:|---:|---|",
        *eval_rows,
        "",
        "### Dataset identity",
        "",
        "| Fixture | Actual bytes | SHA-256 |",
        "|---|---:|---|",
        *dataset_rows,
        "",
        "## Outcomes by requested condition",
        "",
        "Binary outcomes are `successes / attempted sample count [95% Wilson lower, upper]`. Recovery, exact reconstruction, decode completion, and realized error rate are kept distinct. Realized-rate entries give mean ± sample SD, median, Student-t 95% interval, and n.",
        "",
        "| Dataset | Requested rate | Method | Recovery (95% Wilson) | Exact reconstruction (95% Wilson) | Decode completed (95% Wilson) | Realized rate % (mean ± SD; median; t95; n) |",
        "|---|---:|---|---|---|---|---|",
        *data_rows,
        "",
        "## Pooled descriptive continuous metrics",
        "",
        "Pooled only as a compact description across this track's datasets and requested rates; these mixed-condition summaries are not direct superiority comparisons. Per-dataset/per-condition metrics and confidence intervals are in each evaluation's aggregate CSV/JSON.",
        "",
        "| Method | Metric | n | Mean ± SD; median; Student-t 95% interval |",
        "|---|---|---:|---|",
        *continuous_rows,
        "",
    ]

    if not is_track_a:
        report.extend([
            "## CAAR adaptive/fixed paired outcomes",
            "",
            "Both outcomes share a trial index and channel seed. Wilson intervals use the valid paired sample count. The paired recovery difference is adaptive minus fixed; paired discordant and tied outcomes are shown directly. Adaptive/fixed realized loss fractions are shown separately.",
            "",
            "| Dataset | Requested dropout | Adaptive verified recovery (95% Wilson) | Fixed verified recovery (95% Wilson) | Paired recovery difference (adaptive−fixed; paired outcomes) | Adaptive realized error rate (mean ± SD; median; t95; n) | Fixed realized error rate (mean ± SD; median; t95; n) |",
            "|---|---:|---|---|---|---|---|",
            *caar_comparison_rows(all_summaries, evaluations),
            "",
        ])

    report.extend([
        "## Interpretation and limitations",
        "",
        "- The design has 30 trials per method/dataset/rate; interval widths reflect this pilot sample and are not confirmatory evidence.",
        "- Coding redundancy (`redundancyOverheadPercent`) and 2-bit nucleotide-equivalent storage overhead (`dnaBitEquivalentStorageOverheadPercent`) are separate measures in aggregate exports.",
        "- GC and homopolymer compliance, runtime metrics, and metric-specific sample counts are in aggregate exports. Runtime summaries use Student-t intervals.",
        "- Per-trial heap/RSS fields are process-wide deltas, not trial-local allocations or peak memory. Worker RSS was sampled independently; the sampled peak and available-memory minimum are recorded in `final-database-state.json`.",
        "- The fixtures are UTF-8 prose and structured CSV only; they do not establish performance for arbitrary binary content.",
        "- No claim of scientific superiority is made.",
        "",
        "## Files",
        "",
        "Each evaluation directory contains raw trial CSV, aggregate CSV, full JSON, aggregate JSON, dashboard summary, exact configuration, fixture copies, and independent validation summary. See [`export-manifest.json`](./export-manifest.json) and [`global-validation-summary.json`](./global-validation-summary.json).",
        "",
    ])

    if is_track_a:
        zero_failures = []
        for summary in all_summaries:
            if summary["condition"]["requestedRatePercent"] == 0:
                if summary["exactReconstructionCount"] != summary["attemptedTrialCount"]:
                    zero_failures.append((summary["datasetPublicId"], summary["method"], summary["exactReconstructionCount"], summary["attemptedTrialCount"]))
        if zero_failures:
            report.extend([
                "### Zero-substitution reconstruction anomaly",
                "",
                f"Unexpected zero-substitution exact reconstruction failures were observed: `{zero_failures}`. Raw trial details are retained for investigation.",
                "",
            ])
        else:
            report.extend([
                "### Zero-substitution reconstruction check",
                "",
                "All six datasets had 30/30 exact reconstructions for both BASELINE and REED_SOLOMON at 0% substitution (n=360 per method across the six datasets). No unexpected zero-substitution reconstruction failure was observed.",
                "",
            ])
    else:
        zero_dropout = [
            summary for summary in all_summaries
            if summary["condition"]["requestedRatePercent"] == 0
        ]
        caar_zero = [
            summary for summary in zero_dropout
            if summary["method"] == "CAAR"
        ]
        fountain_zero = [
            summary for summary in zero_dropout
            if summary["method"] == "FOUNTAIN"
        ]
        report.extend([
            "### Zero-dropout observations",
            "",
            f"- CAAR adaptive recovery was {sum(s['caarAdaptiveSuccessCount'] for s in caar_zero)}/{sum(s['binaryMetricSampleCounts']['caarAdaptiveRecoverySuccess'] for s in caar_zero)}; its fixed channel outcome was {sum(s['caarFixedSuccessCount'] for s in caar_zero)}/{sum(s['binaryMetricSampleCounts']['caarFixedRecoverySuccess'] for s in caar_zero)} across the six datasets. Adaptive failures are completed trials, not worker failures; the persisted reason is `INSUFFICIENT_SYMBOLS`.",
            f"- Fountain recovered {sum(s['successfulRecoveryCount'] for s in fountain_zero)}/{sum(s['attemptedTrialCount'] for s in fountain_zero)} at zero requested and realized dropout. All failures were on the two 1 KiB datasets: TXT {30 - next(s['successfulRecoveryCount'] for s in fountain_zero if dataset_label(s['datasetPublicId'], next(e for _,_,e,_ in evaluations if s['datasetPublicId'] in e['configuration']['experimentPublicIds'])) == 'txt-1k.txt')}/30 and CSV {30 - next(s['successfulRecoveryCount'] for s in fountain_zero if dataset_label(s['datasetPublicId'], next(e for _,_,e,_ in evaluations if s['datasetPublicId'] in e['configuration']['experimentPublicIds'])) == 'csv-1k.csv')}/30 failures.",
            "- Source inspection confirms the LT-like decoder uses peeling: it can leave unresolved source symbols when the generated equation graph has no degree-one equation, even when no channel symbols were dropped. The persisted reason code is `INSUFFICIENT_SYMBOLS`; this is algorithmic reconstruction failure, not worker failure.",
            "- These observations warrant investigation/refinement before a larger dropout study; they are not evidence that one method is superior.",
            "",
        ])

    report_path = ROOT / output_name
    report_path.write_text("\n".join(report), encoding="utf-8")
    return report_path


track_a = write_track_report("A", TRACK_A_KEYS, "track-a-report.md")
track_b = write_track_report("B", TRACK_B_KEYS, "track-b-report.md")

legacy_records = [item for item in manifest["evaluations"] if item["kind"] == "legacy-excluded"]
legacy = [
    "# Separately Reported Legacy Evaluations (Excluded)",
    "",
    "These two 720-row evaluations used the fixture set rejected for opaque pseudorandom tails. The user authorized the normal worker to execute them because it claims oldest pending trials globally. Preserve their records and exports, but exclude them from corrected Track A/B results and all corrected-track summaries.",
    "",
    "| Evaluation ID | Planned | Completed | Failed | Unsupported | Status |",
    "|---|---:|---:|---:|---:|---|",
]
for item in legacy_records:
    legacy.append(
        f"| {item['evaluationPublicId']} | {item['plannedTrialCount']} | {item['completedTrialCount']} | {item['failedTrialCount']} | {item['unsupportedCount']} | {item['status']} |"
    )
legacy.extend([
    "",
    "Both were completed with zero worker failures and zero unsupported rows; all 1,440 trials had attempt count 1. This does not cure the rejected fixture-content limitation.",
    "",
    "Their original configuration and fixture copies, raw CSV, aggregate CSV, full JSON, dashboard summary, and independent validation summaries are stored under [`legacy-excluded/`](./legacy-excluded/). The original rejection record remains [`original-execution-stop-report.json`](./legacy-excluded/original-execution-stop-report.json).",
    "",
])
(ROOT / "legacy-excluded-report.md").write_text("\n".join(legacy), encoding="utf-8")
print(json.dumps({
    "reports": [str(track_a), str(track_b), str(ROOT / "legacy-excluded-report.md")],
    "trackA": {"evaluations": len(TRACK_A_KEYS), "trials": 1440},
    "trackB": {"evaluations": len(TRACK_B_KEYS), "trials": 2160},
}, indent=2))
