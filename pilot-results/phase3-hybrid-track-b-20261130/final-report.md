# Post-Hybrid Controlled Track B Evaluation

## Evaluation IDs
- TXT-1K: `cmx2zk8ml0007l5hyu1spco2z` — COMPLETED 360/360, 0 failed, 0 unsupported
- CSV-1K: `cmx2zk92l0009l5hyqzfc72hf` — COMPLETED 360/360, 0 failed, 0 unsupported
- TXT-10K: `cmx2zk99s000bl5hyol4jbkah` — COMPLETED 360/360, 0 failed, 0 unsupported
- CSV-10K: `cmx2zk9iq000dl5hyc02pfqe6` — COMPLETED 360/360, 0 failed, 0 unsupported
- TXT-100K: `cmx303zdf000fl5hyjq0fq90k` — COMPLETED 360/360, 0 failed, 0 unsupported
- CSV-100K: `cmx303zt5000hl5hyt3e6qksv` — COMPLETED 360/360, 0 failed, 0 unsupported

## Configuration
- Methods: BASELINE, FOUNTAIN, CAAR
- Channel: DROPOUT; rates: 0%, 5%, 20%, 50%; 30 trials per method/rate
- Master seed: 20261130
- Fountain/fixed overhead: 1.5; symbol size: 64 bytes
- Adaptive minimum/maximum/safety: 0.1 / 5 / 1.5
- Biological constraints: GC 40–60%, maximum homopolymer 3

## Exact-recovery matrix (new / 30)

| Dataset | Method | 0% | 5% | 20% | 50% |
| TXT-1K | BASELINE | 30/30 | 25/30 | 23/30 | 6/30 |
| TXT-1K | FOUNTAIN | 30/30 | 30/30 | 30/30 | 24/30 |
| TXT-1K | CAAR | 19/30 | 20/30 | 27/30 | 24/30 |
| CSV-1K | BASELINE | 30/30 | 26/30 | 19/30 | 8/30 |
| CSV-1K | FOUNTAIN | 30/30 | 30/30 | 30/30 | 24/30 |
| CSV-1K | CAAR | 20/30 | 18/30 | 21/30 | 27/30 |
| TXT-10K | BASELINE | 30/30 | 16/30 | 1/30 | 0/30 |
| TXT-10K | FOUNTAIN | 30/30 | 30/30 | 30/30 | 29/30 |
| TXT-10K | CAAR | 30/30 | 29/30 | 30/30 | 30/30 |
| CSV-10K | BASELINE | 30/30 | 14/30 | 6/30 | 0/30 |
| CSV-10K | FOUNTAIN | 30/30 | 30/30 | 30/30 | 30/30 |
| CSV-10K | CAAR | 29/30 | 29/30 | 30/30 | 30/30 |
| TXT-100K | BASELINE | 30/30 | 0/30 | 0/30 | 0/30 |
| TXT-100K | FOUNTAIN | 30/30 | 30/30 | 30/30 | 18/30 |
| TXT-100K | CAAR | 0/30 | 0/30 | 0/30 | 28/30 |
| CSV-100K | BASELINE | 30/30 | 0/30 | 0/30 | 0/30 |
| CSV-100K | FOUNTAIN | 30/30 | 30/30 | 30/30 | 17/30 |
| CSV-100K | CAAR | 0/30 | 0/30 | 0/30 | 30/30 |

## CAAR adaptive versus fixed (new)

| Dataset | Rate | Adaptive | Fixed | Adaptive-only | Fixed-only | Both | Neither | Difference |
| TXT-1K | 0% | 19/30 | 30/30 | 0 | 11 | 19 | 0 | -0.367 |
| TXT-1K | 5% | 20/30 | 30/30 | 0 | 10 | 20 | 0 | -0.333 |
| TXT-1K | 20% | 27/30 | 30/30 | 0 | 3 | 27 | 0 | -0.100 |
| TXT-1K | 50% | 24/30 | 20/30 | 4 | 0 | 20 | 6 | 0.133 |
| CSV-1K | 0% | 20/30 | 30/30 | 0 | 10 | 20 | 0 | -0.333 |
| CSV-1K | 5% | 18/30 | 30/30 | 0 | 12 | 18 | 0 | -0.400 |
| CSV-1K | 20% | 21/30 | 30/30 | 0 | 9 | 21 | 0 | -0.300 |
| CSV-1K | 50% | 27/30 | 23/30 | 4 | 0 | 23 | 3 | 0.133 |
| TXT-10K | 0% | 30/30 | 30/30 | 0 | 0 | 30 | 0 | 0.000 |
| TXT-10K | 5% | 29/30 | 30/30 | 0 | 1 | 29 | 0 | -0.033 |
| TXT-10K | 20% | 30/30 | 30/30 | 0 | 0 | 30 | 0 | 0.000 |
| TXT-10K | 50% | 30/30 | 30/30 | 0 | 0 | 30 | 0 | 0.000 |
| CSV-10K | 0% | 29/30 | 30/30 | 0 | 1 | 29 | 0 | -0.033 |
| CSV-10K | 5% | 29/30 | 30/30 | 0 | 1 | 29 | 0 | -0.033 |
| CSV-10K | 20% | 30/30 | 30/30 | 0 | 0 | 30 | 0 | 0.000 |
| CSV-10K | 50% | 30/30 | 30/30 | 0 | 0 | 30 | 0 | 0.000 |
| TXT-100K | 0% | 0/30 | 30/30 | 0 | 30 | 0 | 0 | -1.000 |
| TXT-100K | 5% | 0/30 | 30/30 | 0 | 30 | 0 | 0 | -1.000 |
| TXT-100K | 20% | 0/30 | 30/30 | 0 | 30 | 0 | 0 | -1.000 |
| TXT-100K | 50% | 28/30 | 17/30 | 11 | 0 | 17 | 2 | 0.367 |
| CSV-100K | 0% | 0/30 | 30/30 | 0 | 30 | 0 | 0 | -1.000 |
| CSV-100K | 5% | 0/30 | 30/30 | 0 | 30 | 0 | 0 | -1.000 |
| CSV-100K | 20% | 0/30 | 30/30 | 0 | 30 | 0 | 0 | -1.000 |
| CSV-100K | 50% | 30/30 | 18/30 | 12 | 0 | 18 | 0 | 0.400 |

## Hybrid-decoder findings
- TXT-1K: Fountain had 30/30 exact recovery at 0%, 5%, and 20%; 24/30 at 50%. Previous 0% result was 28/30.
- CSV-1K: Fountain had 30/30 exact recovery at 0%, 5%, and 20%; 24/30 at 50%. Previous 0% result was 26/30.
- TXT-10K: Fountain 30/30 at 0%, 5%, and 20%; 29/30 at 50%; previous 50% was 2/30.
- CSV-10K: Fountain 30/30 at every tested rate; previous 50% was 2/30.
- 100K: Fountain peeling remained the 0–20% fast path. At 50%, 12 TXT/13 CSV trials hit resource limits; remaining trials recovered exactly.
- Previous Track B 100K 50% results: TXT Fountain 18/30, CSV Fountain 24/30. The hybrid result was 24/30 TXT and 17/30 CSV.
- 1K and 10K CAAR adaptive paths showed elimination recovery and rank deficiency; fixed stayed competitive or better.
- 100K CAAR adaptive hit resource limit at 0%, 5%, and 20%; fixed recovered 30/30 at those rates.
- 100K CAAR adaptive improved to 28/30 TXT and 30/30 CSV at 50%, while fixed was 17/30 TXT and 18/30 CSV.

## Remaining limitations
- Hybrid elimination currently has residual size and operation limits, so full-rank 100K adaptive residual systems can be capped at RESOURCE_LIMIT_EXCEEDED.
- Rank-deficient outcomes remain genuinely insufficient-independent-equation limitations.
- This is exploratory: no statistical superiority claim is made.

## Runtime and process-memory observations
- 1K median recovery: TXT 3.263 ms, CSV 3.133 ms; 10K median recovery: TXT 30.685 ms, CSV 32.350 ms.
- 100K median recovery: TXT 753.089 ms, CSV 754.045 ms; maximum observed recovery: 1797.865 ms TXT and 1783.731 ms CSV.
- Maximum observed decode time: 3.391 ms TXT-1K, 2.348 ms CSV-1K, 10.047 ms TXT-10K, 8.367 ms CSV-10K, 63.659 ms TXT-100K, and 71.610 ms CSV-100K.
- Process-wide heap and RSS values are delta measurements, can be negative, and are not formal peak-memory limits. The exported `final-validation.json` retains median, minimum, maximum, and sum for each file size and metric.

## Validation
- Exported raw CSV, aggregate CSV, full JSON, aggregate JSON, evaluation JSON, and configuration for every evaluation.
- Full JSON and raw CSV contain 360 trial rows for each evaluation.
- No failed trials, unsupported rows, hash mismatches, or nonterminal trials were found in the new exports.
- Database after the experiment: 23 evaluations, 9,100 trials, zero nonterminal trials.
- Historical 17-evaluation/6,940-trial pre-experiment fingerprint was not regenerated; the new full database fingerprint is `e55436cac671a80a4a8e99a71af67cafa6e3cca4819b1f826fabe331acdbebc1`.
- Historical pilot exports and records were preserved and no application code, schema, configuration, or historical exports were changed.

## Recommendation
The hybrid decoder should proceed to a separate redundancy-calibration research task. Before larger experiments, address 100K adaptive residual resource limits and measure whether decoder-aware/decoder-capable redundancy calibration improves 1K and 10K adaptive recovery.
