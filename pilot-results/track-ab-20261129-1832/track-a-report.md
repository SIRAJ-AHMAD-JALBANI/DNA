# Track A — Substitution pilot

**Evaluation:** `cmx1vw9ez000dojg8mprnx2v7`<br>
**Observed status:** COMPLETED; 720 planned/persisted, 720 completed, 0 worker-failed, 0 unsupported. All trials had attempt count 1.

## Design

- TXT datasets at 1 KiB, 10 KiB, 100 KiB; BASELINE and REED_SOLOMON; SUBSTITUTION at 0%, 0.25%, 1%, 5%; 30 trials per method/dataset/rate.
- Master seed `20261129`; same dataset, condition, and trial index paired across methods with deterministic channel seeds and distinct algorithm seeds.
- Reed-Solomon parity length 16. Biological constraints: GC 40–60%, max homopolymer 3; policy REPORT. Workload estimate: 720 planned, 0 unsupported.

### Datasets

| Size | Dataset ID | SHA-256 |
|---:|---|---|
| 1024 B | `cmx1vuz2z0001ojg8ya6row36` | `59f6eca8af804f18204f125fbf5b8437bac9b03cddbb251a79fa28e8c65cf448` |
| 10240 B | `cmx1vuz410003ojg87rc76jhh` | `af8c1ab6a224aaf47178bd7a9755085f3bbc507bbd1c68137398da4507e3104a` |
| 102400 B | `cmx1vuz550005ojg8ifuj1w9i` | `da296235008148a49d298ade4147c28d546427633a74cd3e33cfb78bff6a509f` |

## Recovery outcomes

Intervals are Wilson 95%, calculated with each metric’s observed sample count. Realized substitutions are reported separately from the requested probability.

| Dataset bytes | Method | Requested | Realized mean errors: count; rate | Exact reconstruction count/n; Wilson 95% | Decode completion count/n; Wilson 95% |
|---:|---|---:|---|---|---|
| 1024 | BASELINE | 0% | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] |
| 1024 | BASELINE | 0.25% | 10.200; 0.249% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 1024 | BASELINE | 1% | 39.600; 0.967% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 1024 | BASELINE | 5% | 201.400; 4.917% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 1024 | REED_SOLOMON | 0% | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] |
| 1024 | REED_SOLOMON | 0.25% | 9.500; 0.215% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] |
| 1024 | REED_SOLOMON | 1% | 43.433; 0.984% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] |
| 1024 | REED_SOLOMON | 5% | 221.500; 5.016% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] |
| 10240 | BASELINE | 0% | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] |
| 10240 | BASELINE | 0.25% | 101.733; 0.248% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 10240 | BASELINE | 1% | 412.067; 1.006% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 10240 | BASELINE | 5% | 2043.433; 4.989% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 10240 | REED_SOLOMON | 0% | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] |
| 10240 | REED_SOLOMON | 0.25% | 108.300; 0.248% | 29/30 (96.7%); [0.833, 0.994] | 29/30 (96.7%); [0.833, 0.994] |
| 10240 | REED_SOLOMON | 1% | 440.933; 1.009% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] |
| 10240 | REED_SOLOMON | 5% | 2186.000; 5.001% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] |
| 102400 | BASELINE | 0% | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] |
| 102400 | BASELINE | 0.25% | 1022.333; 0.250% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 102400 | BASELINE | 1% | 4077.433; 0.995% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 102400 | BASELINE | 5% | 20485.133; 5.001% | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 102400 | REED_SOLOMON | 0% | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] |
| 102400 | REED_SOLOMON | 0.25% | 1093.100; 0.250% | 16/30 (53.3%); [0.361, 0.698] | 16/30 (53.3%); [0.361, 0.698] |
| 102400 | REED_SOLOMON | 1% | 4392.467; 1.005% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] |
| 102400 | REED_SOLOMON | 5% | 21909.600; 5.013% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] |

## Storage and runtime outcomes

Continuous values are mean (sample SD; median; Student-t 95% CI; metric-specific n). The aggregate CSV contains all metrics and sample counts. DNA-bit-equivalent storage overhead is `((nucleotideCount * 2 / 8) - originalByteCount) / originalByteCount * 100`; nucleotide expansion is separately `nucleotideCount / originalByteCount`. Coding redundancy is separately `(codedPayloadByteCount - originalByteCount) / originalByteCount * 100`. These assume two bits per encoded nucleotide and byte counts for the input/payload; they do not measure physical synthesis or DNA storage cost.

| Dataset bytes | Method | Requested | DNA-bit overhead % | Coding redundancy % | Encode ms | Decode ms | Recovery ms |
|---:|---|---:|---|---|---|---|---|
| 1024 | BASELINE | 0% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.921 (SD 0.270; median 0.873; CI [0.820, 1.022]; n=30) | 0.760 (SD 0.565; median 0.588; CI [0.549, 0.971]; n=30) | 4.069 (SD 1.930; median 3.618; CI [3.348, 4.790]; n=30) |
| 1024 | BASELINE | 0.25% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.802 (SD 0.246; median 0.668; CI [0.710, 0.893]; n=30) | 0.469 (SD 0.192; median 0.370; CI [0.397, 0.540]; n=30) | 2.957 (SD 0.797; median 2.783; CI [2.659, 3.254]; n=30) |
| 1024 | BASELINE | 1% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.932 (SD 0.376; median 0.826; CI [0.791, 1.072]; n=30) | 0.491 (SD 0.269; median 0.404; CI [0.391, 0.592]; n=30) | 3.830 (SD 2.590; median 2.860; CI [2.863, 4.797]; n=30) |
| 1024 | BASELINE | 5% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.979 (SD 0.532; median 0.763; CI [0.781, 1.178]; n=30) | 0.663 (SD 0.481; median 0.553; CI [0.483, 0.842]; n=30) | 3.703 (SD 1.909; median 3.141; CI [2.990, 4.416]; n=30) |
| 1024 | REED_SOLOMON | 0% | 7.812 (SD 0.000; median 7.812; CI [7.812, 7.812]; n=30) | 7.812 (SD 0.000; median 7.812; CI [7.812, 7.812]; n=30) | 0.385 (SD 0.431; median 0.313; CI [0.225, 0.546]; n=30) | 1.069 (SD 0.260; median 1.030; CI [0.972, 1.166]; n=30) | 4.768 (SD 2.562; median 4.266; CI [3.811, 5.725]; n=30) |
| 1024 | REED_SOLOMON | 0.25% | 7.812 (SD 0.000; median 7.812; CI [7.812, 7.812]; n=30) | 7.812 (SD 0.000; median 7.812; CI [7.812, 7.812]; n=30) | 0.295 (SD 0.102; median 0.238; CI [0.257, 0.333]; n=30) | 1.592 (SD 0.654; median 1.367; CI [1.348, 1.836]; n=30) | 4.765 (SD 1.130; median 4.759; CI [4.343, 5.187]; n=30) |
| 1024 | REED_SOLOMON | 1% | 7.812 (SD 0.000; median 7.812; CI [7.812, 7.812]; n=30) | 7.812 (SD 0.000; median 7.812; CI [7.812, 7.812]; n=30) | 0.283 (SD 0.087; median 0.226; CI [0.250, 0.315]; n=30) | 1.306 (SD 1.018; median 0.957; CI [0.926, 1.685]; n=30) | 4.742 (SD 2.460; median 3.642; CI [3.823, 5.660]; n=30) |
| 1024 | REED_SOLOMON | 5% | 7.812 (SD 0.000; median 7.812; CI [7.812, 7.812]; n=30) | 7.812 (SD 0.000; median 7.812; CI [7.812, 7.812]; n=30) | 0.327 (SD 0.093; median 0.349; CI [0.292, 0.361]; n=30) | 0.607 (SD 0.382; median 0.533; CI [0.465, 0.750]; n=30) | 4.117 (SD 1.105; median 4.132; CI [3.705, 4.530]; n=30) |
| 10240 | BASELINE | 0% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 11.957 (SD 5.836; median 10.634; CI [9.778, 14.136]; n=30) | 5.135 (SD 2.850; median 4.490; CI [4.071, 6.199]; n=30) | 37.438 (SD 16.027; median 33.215; CI [31.454, 43.422]; n=30) |
| 10240 | BASELINE | 0.25% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 12.486 (SD 6.531; median 11.248; CI [10.048, 14.925]; n=30) | 3.842 (SD 1.290; median 3.966; CI [3.360, 4.323]; n=30) | 37.665 (SD 19.948; median 32.412; CI [30.217, 45.114]; n=30) |
| 10240 | BASELINE | 1% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 8.066 (SD 2.340; median 7.261; CI [7.193, 8.940]; n=30) | 3.758 (SD 1.952; median 2.801; CI [3.029, 4.486]; n=30) | 28.326 (SD 10.733; median 24.718; CI [24.319, 32.333]; n=30) |
| 10240 | BASELINE | 5% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 11.869 (SD 6.270; median 10.116; CI [9.529, 14.210]; n=30) | 4.758 (SD 2.343; median 4.065; CI [3.883, 5.633]; n=30) | 37.992 (SD 15.809; median 32.599; CI [32.090, 43.895]; n=30) |
| 10240 | REED_SOLOMON | 0% | 6.719 (SD 0.000; median 6.719; CI [6.719, 6.719]; n=30) | 6.719 (SD 0.000; median 6.719; CI [6.719, 6.719]; n=30) | 4.295 (SD 2.171; median 3.552; CI [3.485, 5.106]; n=30) | 13.649 (SD 5.177; median 12.702; CI [11.716, 15.582]; n=30) | 55.482 (SD 20.874; median 50.808; CI [47.689, 63.276]; n=30) |
| 10240 | REED_SOLOMON | 0.25% | 6.719 (SD 0.000; median 6.719; CI [6.719, 6.719]; n=30) | 6.719 (SD 0.000; median 6.719; CI [6.719, 6.719]; n=30) | 3.850 (SD 2.390; median 3.319; CI [2.958, 4.743]; n=30) | 15.465 (SD 10.197; median 12.600; CI [11.658, 19.272]; n=30) | 56.478 (SD 33.631; median 47.088; CI [43.921, 69.035]; n=30) |
| 10240 | REED_SOLOMON | 1% | 6.719 (SD 0.000; median 6.719; CI [6.719, 6.719]; n=30) | 6.719 (SD 0.000; median 6.719; CI [6.719, 6.719]; n=30) | 2.562 (SD 0.744; median 2.172; CI [2.284, 2.840]; n=30) | 5.992 (SD 1.859; median 5.849; CI [5.298, 6.686]; n=30) | 33.126 (SD 6.665; median 31.624; CI [30.637, 35.614]; n=30) |
| 10240 | REED_SOLOMON | 5% | 6.719 (SD 0.000; median 6.719; CI [6.719, 6.719]; n=30) | 6.719 (SD 0.000; median 6.719; CI [6.719, 6.719]; n=30) | 3.548 (SD 3.171; median 2.676; CI [2.364, 4.731]; n=30) | 3.078 (SD 1.374; median 2.593; CI [2.565, 3.591]; n=30) | 42.595 (SD 27.674; median 33.709; CI [32.262, 52.927]; n=30) |
| 102400 | BASELINE | 0% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 88.269 (SD 17.527; median 83.788; CI [81.725, 94.813]; n=30) | 34.947 (SD 8.604; median 31.587; CI [31.734, 38.159]; n=30) | 267.059 (SD 42.079; median 261.549; CI [251.348, 282.770]; n=30) |
| 102400 | BASELINE | 0.25% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 82.639 (SD 15.128; median 78.863; CI [76.991, 88.288]; n=30) | 33.458 (SD 7.909; median 30.409; CI [30.505, 36.411]; n=30) | 251.373 (SD 22.767; median 249.707; CI [242.873, 259.873]; n=30) |
| 102400 | BASELINE | 1% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 75.134 (SD 11.115; median 71.582; CI [70.985, 79.284]; n=30) | 34.528 (SD 8.046; median 30.651; CI [31.524, 37.532]; n=30) | 245.163 (SD 32.709; median 233.643; CI [232.950, 257.375]; n=30) |
| 102400 | BASELINE | 5% | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 77.731 (SD 31.482; median 66.393; CI [65.977, 89.485]; n=30) | 32.667 (SD 5.516; median 32.646; CI [30.607, 34.726]; n=30) | 240.221 (SD 48.271; median 226.615; CI [222.198, 258.244]; n=30) |
| 102400 | REED_SOLOMON | 0% | 6.703 (SD 0.000; median 6.703; CI [6.703, 6.703]; n=30) | 6.703 (SD 0.000; median 6.703; CI [6.703, 6.703]; n=30) | 26.514 (SD 6.404; median 24.182; CI [24.123, 28.905]; n=30) | 88.722 (SD 18.498; median 81.298; CI [81.815, 95.628]; n=30) | 365.954 (SD 77.251; median 341.325; CI [337.111, 394.797]; n=30) |
| 102400 | REED_SOLOMON | 0.25% | 6.703 (SD 0.000; median 6.703; CI [6.703, 6.703]; n=30) | 6.703 (SD 0.000; median 6.703; CI [6.703, 6.703]; n=30) | 23.101 (SD 5.287; median 21.818; CI [21.127, 25.075]; n=30) | 98.452 (SD 24.485; median 88.575; CI [89.310, 107.594]; n=30) | 349.717 (SD 63.296; median 326.154; CI [326.085, 373.349]; n=30) |
| 102400 | REED_SOLOMON | 1% | 6.703 (SD 0.000; median 6.703; CI [6.703, 6.703]; n=30) | 6.703 (SD 0.000; median 6.703; CI [6.703, 6.703]; n=30) | 24.742 (SD 13.101; median 21.356; CI [19.850, 29.633]; n=30) | 49.479 (SD 6.881; median 47.436; CI [46.910, 52.048]; n=30) | 304.303 (SD 50.465; median 290.162; CI [285.461, 323.144]; n=30) |
| 102400 | REED_SOLOMON | 5% | 6.703 (SD 0.000; median 6.703; CI [6.703, 6.703]; n=30) | 6.703 (SD 0.000; median 6.703; CI [6.703, 6.703]; n=30) | 24.404 (SD 6.429; median 21.107; CI [22.004, 26.804]; n=30) | 23.016 (SD 2.979; median 21.857; CI [21.904, 24.128]; n=30) | 275.941 (SD 49.425; median 258.211; CI [257.487, 294.394]; n=30) |

## Observations and limitations

- At 0% substitution, all 180 trials reconstructed exactly. At positive rates BASELINE decode completed but hash verification failed in all 270 trials; these are completed algorithm outcomes, not worker failures.
- RS exact recovery at 0.25%: 30/30 (1 KiB), 29/30 (10 KiB), 16/30 (100 KiB); at 1% and 5%: 0/30 for every size. Increasing failures with dataset size/error load are observed pilot results, not a universal correction threshold.
- Reason codes preserve BASELINE `HASH_MISMATCH` and RS `CORRECTION_FAILED`; no planned rows were removed.
- Independent checks: 72 Wilson intervals, 696 Student-t mean intervals, 1,272 aggregate CSV/JSON metric checks, 360 paired channel-seed groups, 720 unique algorithm seeds. Raw CSV/JSON identities and successful reconstructed hashes matched; dashboard/detail summary matched export within 1e-12 relative tolerance.
- Memory measurements are process-wide heap/RSS deltas, not trial-local allocation or peak memory; garbage collection and concurrent workers can affect them.
- This is a pipeline pilot, not evidence of scientific superiority.

## Evidence

- [Raw trial CSV](./track-a/cmx1vw9ez000dojg8mprnx2v7/raw-trials.csv)
- [Aggregate CSV](./track-a/cmx1vw9ez000dojg8mprnx2v7/aggregate.csv)
- [Full JSON export](./track-a/cmx1vw9ez000dojg8mprnx2v7/evaluation.json)
- [Evaluation configuration](./track-a/cmx1vw9ez000dojg8mprnx2v7/evaluation-config.json)
- [Validation summary](./track-a/cmx1vw9ez000dojg8mprnx2v7/validation-summary.json)
- [Dataset manifest](./dataset-manifest.json)
- [Preflight estimates](./preflight-estimates.json)
