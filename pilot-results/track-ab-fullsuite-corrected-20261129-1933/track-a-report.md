# Track A — Substitution Pilot Results

Captured 2026-11-30T06:03:07.412990+00:00. Exploratory pipeline/variance pilot only; these results do not establish algorithm superiority.

## Execution

- Channel: substitution; methods: BASELINE, REED_SOLOMON.
- Configuration: 30 trials per method/dataset/condition; master seed `20261129`; GC 40–60%; maximum homopolymer 3.
- Options: `{"caarMaximumOverhead": 5, "caarMinimumOverhead": 0.1, "caarSafetyFactor": 1.5, "fountainOverhead": 1.5, "fountainSymbolSize": 64, "reedSolomonParityLength": 16}`.
- Evaluation accounting: planned 1440; completed 1440; failed 0; unsupported 0.
- All conditions were supported as planned; unsupported trials are zero.
- One normal worker completed all trials at attempt count 1; there were no worker retries or stale-trial recoveries.
- Legacy evaluations using rejected fixtures are reported separately and excluded from this track.

### Evaluations

| Evaluation ID | Dataset(s) | Planned | Completed | Failed | Unsupported | Evidence |
|---|---|---:|---:|---:|---:|---|
| cmx1y0k3o000dpu205u857mt2 | txt-1k.txt, txt-10k.txt, txt-100k.txt | 720 | 720 | 0 | 0 | [exports](./evaluations/track-a-txt/) |
| cmx1y17de000fpu20mvlmff6y | csv-1k.csv, csv-10k.csv, csv-100k.csv | 720 | 720 | 0 | 0 | [exports](./evaluations/track-a-csv/) |

### Dataset identity

| Fixture | Actual bytes | SHA-256 |
|---|---:|---|
| txt-1k.txt | 1,070 | `9a6993fbea0bd826b701eaf4e84e03b98e74624ed6945a8584e35c9da0ec7f49` |
| txt-10k.txt | 10,290 | `090425fa4090165ead48e8b554d6c39d839892775c4a200cccf3ba074f2be57a` |
| txt-100k.txt | 102,486 | `c8a0065957825ddd6b549ffd01558e6d57bcf0b7be95a195fe9b864ce4c18d1d` |
| csv-1k.csv | 1,079 | `aa721f0261a44c227c0d2b91c9b0502e653b501bb5704e4a4cc32ffab0945ddb` |
| csv-10k.csv | 10,298 | `69e9681cf826fb6ce9b9c32039f8a7b6852a20b6f70c26bab687ee3b04832b4c` |
| csv-100k.csv | 102,491 | `e6f6a07f3497b97f9630c13e3a3296b08c7e29d7b3fe71d0db0de48b6b4098ad` |

## Outcomes by requested condition

Binary outcomes are `successes / attempted sample count [95% Wilson lower, upper]`. Recovery, exact reconstruction, decode completion, and realized error rate are kept distinct. Realized-rate entries give mean ± sample SD, median, Student-t 95% interval, and n.

| Dataset | Requested rate | Method | Recovery (95% Wilson) | Exact reconstruction (95% Wilson) | Decode completed (95% Wilson) | Realized rate % (mean ± SD; median; t95; n) |
|---|---:|---|---|---|---|---|
| txt-1k.txt | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-1k.txt | 0% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-1k.txt | 0.25% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 0.266 ± 0.072; median 0.257; t95 [0.239, 0.292], n=30 |
| txt-1k.txt | 0.25% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.243 ± 0.080; median 0.239; t95 [0.214, 0.273], n=30 |
| txt-1k.txt | 1% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 1.022 ± 0.178; median 1.016; t95 [0.955, 1.088], n=30 |
| txt-1k.txt | 1% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 1.024 ± 0.155; median 1.043; t95 [0.966, 1.082], n=30 |
| txt-1k.txt | 5% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 4.914 ± 0.342; median 4.883; t95 [4.786, 5.041], n=30 |
| txt-1k.txt | 5% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 4.957 ± 0.381; median 5.000; t95 [4.814, 5.099], n=30 |
| csv-1k.csv | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-1k.csv | 0% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-1k.csv | 0.25% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 0.245 ± 0.065; median 0.255; t95 [0.220, 0.269], n=30 |
| csv-1k.csv | 0.25% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.265 ± 0.071; median 0.270; t95 [0.238, 0.291], n=30 |
| csv-1k.csv | 1% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 1.018 ± 0.128; median 1.019; t95 [0.970, 1.066], n=30 |
| csv-1k.csv | 1% | REED_SOLOMON | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 0.975 ± 0.163; median 0.981; t95 [0.914, 1.036], n=30 |
| csv-1k.csv | 5% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 5.005 ± 0.299; median 4.970; t95 [4.893, 5.116], n=30 |
| csv-1k.csv | 5% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 5.060 ± 0.307; median 5.037; t95 [4.945, 5.174], n=30 |
| txt-10k.txt | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-10k.txt | 0% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-10k.txt | 0.25% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 0.248 ± 0.022; median 0.250; t95 [0.240, 0.257], n=30 |
| txt-10k.txt | 0.25% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.249 ± 0.020; median 0.244; t95 [0.241, 0.256], n=30 |
| txt-10k.txt | 1% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 0.991 ± 0.053; median 0.983; t95 [0.971, 1.011], n=30 |
| txt-10k.txt | 1% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 1.002 ± 0.048; median 1.011; t95 [0.984, 1.019], n=30 |
| txt-10k.txt | 5% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 5.052 ± 0.107; median 5.046; t95 [5.012, 5.092], n=30 |
| txt-10k.txt | 5% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 5.026 ± 0.106; median 5.028; t95 [4.986, 5.065], n=30 |
| csv-10k.csv | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-10k.csv | 0% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-10k.csv | 0.25% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 0.250 ± 0.029; median 0.255; t95 [0.240, 0.261], n=30 |
| csv-10k.csv | 0.25% | REED_SOLOMON | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 0.247 ± 0.021; median 0.248; t95 [0.239, 0.255], n=30 |
| csv-10k.csv | 1% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 0.994 ± 0.041; median 0.998; t95 [0.979, 1.010], n=30 |
| csv-10k.csv | 1% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0.990 ± 0.036; median 0.984; t95 [0.976, 1.003], n=30 |
| csv-10k.csv | 5% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 4.985 ± 0.087; median 4.972; t95 [4.952, 5.017], n=30 |
| csv-10k.csv | 5% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 4.971 ± 0.108; median 4.960; t95 [4.931, 5.012], n=30 |
| txt-100k.txt | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-100k.txt | 0% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-100k.txt | 0.25% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 0.252 ± 0.006; median 0.252; t95 [0.250, 0.254], n=30 |
| txt-100k.txt | 0.25% | REED_SOLOMON | 17/30 [39.2, 72.6]% | 17/30 [39.2, 72.6]% | 17/30 [39.2, 72.6]% | 0.250 ± 0.009; median 0.249; t95 [0.247, 0.253], n=30 |
| txt-100k.txt | 1% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 1.002 ± 0.015; median 1.003; t95 [0.996, 1.008], n=30 |
| txt-100k.txt | 1% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 1.001 ± 0.019; median 1.005; t95 [0.994, 1.008], n=30 |
| txt-100k.txt | 5% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 5.003 ± 0.031; median 5.001; t95 [4.991, 5.014], n=30 |
| txt-100k.txt | 5% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 4.998 ± 0.035; median 5.004; t95 [4.985, 5.011], n=30 |
| csv-100k.csv | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-100k.csv | 0% | REED_SOLOMON | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-100k.csv | 0.25% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 0.250 ± 0.009; median 0.250; t95 [0.247, 0.253], n=30 |
| csv-100k.csv | 0.25% | REED_SOLOMON | 20/30 [48.8, 80.8]% | 20/30 [48.8, 80.8]% | 20/30 [48.8, 80.8]% | 0.250 ± 0.008; median 0.252; t95 [0.247, 0.253], n=30 |
| csv-100k.csv | 1% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 1.002 ± 0.011; median 1.003; t95 [0.998, 1.007], n=30 |
| csv-100k.csv | 1% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 1.005 ± 0.014; median 1.005; t95 [0.999, 1.010], n=30 |
| csv-100k.csv | 5% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | 5.005 ± 0.034; median 5.005; t95 [4.993, 5.018], n=30 |
| csv-100k.csv | 5% | REED_SOLOMON | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 5.004 ± 0.039; median 5.010; t95 [4.989, 5.018], n=30 |

## Pooled descriptive continuous metrics

Pooled only as a compact description across this track's datasets and requested rates; these mixed-condition summaries are not direct superiority comparisons. Per-dataset/per-condition metrics and confidence intervals are in each evaluation's aggregate CSV/JSON.

| Method | Metric | n | Mean ± SD; median; Student-t 95% interval |
|---|---|---:|---|
| BASELINE | `realizedErrorRate` | 720 | 0.016 ± 0.020; median 0.005; t95 [0.014, 0.017], n=720 |
| BASELINE | `realizedErrorCount` | 720 | 2374.740 ± 5598.509; median 153.500; t95 [1965.116, 2784.365], n=720 |
| BASELINE | `redundancyOverheadPercent` | 720 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=720 |
| BASELINE | `dnaBitEquivalentStorageOverheadPercent` | 720 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=720 |
| BASELINE | `encodingTimeMs` | 720 | 28.450 ± 35.436; median 7.295; t95 [25.857, 31.043], n=720 |
| BASELINE | `decodingTimeMs` | 720 | 12.383 ± 15.564; median 2.793; t95 [11.245, 13.522], n=720 |
| BASELINE | `recoveryTimeMs` | 720 | 91.037 ± 111.341; median 23.471; t95 [82.891, 99.183], n=720 |
| BASELINE | `gcCompliancePercent` | 720 | 81.488 ± 22.482; median 94.959; t95 [79.843, 83.133], n=720 |
| BASELINE | `homopolymerCompliancePercent` | 720 | 47.247 ± 35.646; median 45.792; t95 [44.639, 49.855], n=720 |
| REED_SOLOMON | `realizedErrorRate` | 720 | 0.016 ± 0.020; median 0.005; t95 [0.014, 0.017], n=720 |
| REED_SOLOMON | `realizedErrorCount` | 720 | 2532.601 ± 5970.037; median 159.500; t95 [2095.793, 2969.409], n=720 |
| REED_SOLOMON | `redundancyOverheadPercent` | 720 | 6.994 ± 0.325; median 6.839; t95 [6.970, 7.018], n=720 |
| REED_SOLOMON | `dnaBitEquivalentStorageOverheadPercent` | 720 | 6.994 ± 0.325; median 6.839; t95 [6.970, 7.018], n=720 |
| REED_SOLOMON | `encodingTimeMs` | 720 | 8.530 ± 10.613; median 1.986; t95 [7.753, 9.306], n=720 |
| REED_SOLOMON | `decodingTimeMs` | 720 | 22.628 ± 32.023; median 6.790; t95 [20.285, 24.971], n=720 |
| REED_SOLOMON | `recoveryTimeMs` | 720 | 115.361 ± 142.124; median 31.132; t95 [104.962, 125.760], n=720 |
| REED_SOLOMON | `gcCompliancePercent` | 720 | 100.000 ± 0.000; median 100.000; t95 [100.000, 100.000], n=720 |
| REED_SOLOMON | `homopolymerCompliancePercent` | 720 | 23.858 ± 13.309; median 20.000; t95 [22.884, 24.832], n=720 |

## Interpretation and limitations

- The design has 30 trials per method/dataset/rate; interval widths reflect this pilot sample and are not confirmatory evidence.
- Coding redundancy (`redundancyOverheadPercent`) and 2-bit nucleotide-equivalent storage overhead (`dnaBitEquivalentStorageOverheadPercent`) are separate measures in aggregate exports.
- GC and homopolymer compliance, runtime metrics, and metric-specific sample counts are in aggregate exports. Runtime summaries use Student-t intervals.
- Per-trial heap/RSS fields are process-wide deltas, not trial-local allocations or peak memory. Worker RSS was sampled independently; the sampled peak and available-memory minimum are recorded in `final-database-state.json`.
- The fixtures are UTF-8 prose and structured CSV only; they do not establish performance for arbitrary binary content.
- No claim of scientific superiority is made.

## Files

Each evaluation directory contains raw trial CSV, aggregate CSV, full JSON, aggregate JSON, dashboard summary, exact configuration, fixture copies, and independent validation summary. See [`export-manifest.json`](./export-manifest.json) and [`global-validation-summary.json`](./global-validation-summary.json).

### Zero-substitution reconstruction check

All six datasets had 30/30 exact reconstructions for both BASELINE and REED_SOLOMON at 0% substitution (n=360 per method across the six datasets). No unexpected zero-substitution reconstruction failure was observed.
