# Track B — Dropout pilot

**Three separate evaluations**, one per CSV size. All COMPLETED: 1,080 planned/persisted, 1,080 completed, 0 worker-failed, 0 unsupported; every trial had attempt count 1.

## Design

- BASELINE, FOUNTAIN, CAAR; DROPOUT at 0%, 5%, 20%, 50%; 30 trials per method/dataset/rate.
- Master seed `20261129`. Channel seeds are paired across methods by dataset hash, condition, and trial index; algorithm seeds are distinct. Dataset hashes differ, so size-specific deterministic streams differ.
- Options: `fountainSymbolSize=64`, `fountainOverhead=1.5`, `caarMinimumOverhead=0.1`, `caarMaximumOverhead=5`, `caarSafetyFactor=1.5`; normalized options also retain `reedSolomonParityLength=16`. Constraints: GC 40–60%, max homopolymer 3, REPORT.
- Each workload estimate accepted 360 rows with 0 unsupported.

### Evaluations and dataset hashes

| Dataset | Evaluation ID | SHA-256 |
|---|---|---|
| 1 KiB CSV | `cmx1wjl6s000fojg8bvg08twx` | `dfc2ed097d065f35c927ca8eede9fe4abe265789e919e30b256a0aafee06e3a0` |
| 10 KiB CSV | `cmx1wjld1000hojg83rimapir` | `7ce81aaa569bb73ad47ed08ce459266a08f531062e97188e53d3d991472813f5` |
| 100 KiB CSV | `cmx1wjlir000jojg80dzq6h9e` | `f93adb58b43aa64fd906bffa213f8a530a7a24fe891e5d89abc6bf4b235e21fe` |

## Recovery outcomes

Wilson 95% intervals use the metric-specific binary sample count. Requested dropout probability is not the realized error fraction: channel units and encoded lengths differ by method. CAAR adaptive and fixed outcomes are separate.

| Dataset | Method | Requested | Realized mean errors: count; rate | Exact count/n; Wilson 95% | Decode count/n; Wilson 95% | CAAR adaptive | CAAR fixed |
|---|---|---:|---|---|---|---|---|
| 1 KiB CSV | BASELINE | 0 | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 1 KiB CSV | BASELINE | 5 | 0.033; 3.333% | 29/30 (96.7%); [0.833, 0.994] | 29/30 (96.7%); [0.833, 0.994] | — | — |
| 1 KiB CSV | BASELINE | 20 | 0.200; 20.000% | 24/30 (80.0%); [0.627, 0.905] | 24/30 (80.0%); [0.627, 0.905] | — | — |
| 1 KiB CSV | BASELINE | 50 | 0.467; 46.667% | 16/30 (53.3%); [0.361, 0.698] | 16/30 (53.3%); [0.361, 0.698] | — | — |
| 1 KiB CSV | FOUNTAIN | 0 | 0.000; 0.000% | 28/30 (93.3%); [0.787, 0.982] | 28/30 (93.3%); [0.787, 0.982] | — | — |
| 1 KiB CSV | FOUNTAIN | 5 | 2.000; 5.000% | 28/30 (93.3%); [0.787, 0.982] | 28/30 (93.3%); [0.787, 0.982] | — | — |
| 1 KiB CSV | FOUNTAIN | 20 | 8.233; 20.583% | 25/30 (83.3%); [0.664, 0.927] | 25/30 (83.3%); [0.664, 0.927] | — | — |
| 1 KiB CSV | FOUNTAIN | 50 | 19.633; 49.083% | 5/30 (16.7%); [0.073, 0.336] | 5/30 (16.7%); [0.073, 0.336] | — | — |
| 1 KiB CSV | CAAR | 0 | 0.000; 0.000% | 1/30 (3.3%); [0.006, 0.167] | 1/30 (3.3%); [0.006, 0.167] | 1/30 (3.3%); [0.006, 0.167] | 30/30 (100.0%); [0.886, 1.000] |
| 1 KiB CSV | CAAR | 5 | 1.033; 5.439% | 2/30 (6.7%); [0.018, 0.213] | 2/30 (6.7%); [0.018, 0.213] | 2/30 (6.7%); [0.018, 0.213] | 29/30 (96.7%); [0.833, 0.994] |
| 1 KiB CSV | CAAR | 20 | 4.800; 20.000% | 3/30 (10.0%); [0.035, 0.256] | 3/30 (10.0%); [0.035, 0.256] | 3/30 (10.0%); [0.035, 0.256] | 20/30 (66.7%); [0.488, 0.808] |
| 1 KiB CSV | CAAR | 50 | 20.733; 49.365% | 6/30 (20.0%); [0.095, 0.373] | 6/30 (20.0%); [0.095, 0.373] | 6/30 (20.0%); [0.095, 0.373] | 5/30 (16.7%); [0.073, 0.336] |
| 10 KiB CSV | BASELINE | 0 | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 10 KiB CSV | BASELINE | 5 | 0.333; 3.333% | 20/30 (66.7%); [0.488, 0.808] | 20/30 (66.7%); [0.488, 0.808] | — | — |
| 10 KiB CSV | BASELINE | 20 | 1.800; 18.000% | 3/30 (10.0%); [0.035, 0.256] | 3/30 (10.0%); [0.035, 0.256] | — | — |
| 10 KiB CSV | BASELINE | 50 | 4.967; 49.667% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | — | — |
| 10 KiB CSV | FOUNTAIN | 0 | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 10 KiB CSV | FOUNTAIN | 5 | 19.867; 4.967% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 10 KiB CSV | FOUNTAIN | 20 | 79.400; 19.850% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 10 KiB CSV | FOUNTAIN | 50 | 200.600; 50.150% | 1/30 (3.3%); [0.006, 0.167] | 1/30 (3.3%); [0.006, 0.167] | — | — |
| 10 KiB CSV | CAAR | 0 | 0.000; 0.000% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 10 KiB CSV | CAAR | 5 | 8.967; 4.744% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 10 KiB CSV | CAAR | 20 | 46.033; 19.506% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 10 KiB CSV | CAAR | 50 | 208.300; 50.072% | 4/30 (13.3%); [0.053, 0.297] | 4/30 (13.3%); [0.053, 0.297] | 4/30 (13.3%); [0.053, 0.297] | 2/30 (6.7%); [0.018, 0.213] |
| 100 KiB CSV | BASELINE | 0 | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 100 KiB CSV | BASELINE | 5 | 5.433; 5.433% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | — | — |
| 100 KiB CSV | BASELINE | 20 | 19.833; 19.833% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | — | — |
| 100 KiB CSV | BASELINE | 50 | 49.933; 49.933% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | — | — |
| 100 KiB CSV | FOUNTAIN | 0 | 0.000; 0.000% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 100 KiB CSV | FOUNTAIN | 5 | 200.733; 5.018% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 100 KiB CSV | FOUNTAIN | 20 | 799.933; 19.998% | 30/30 (100.0%); [0.886, 1.000] | 30/30 (100.0%); [0.886, 1.000] | — | — |
| 100 KiB CSV | FOUNTAIN | 50 | 1998.200; 49.955% | 18/30 (60.0%); [0.423, 0.754] | 18/30 (60.0%); [0.423, 0.754] | — | — |
| 100 KiB CSV | CAAR | 0 | 0.000; 0.000% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 100 KiB CSV | CAAR | 5 | 94.467; 5.006% | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] |
| 100 KiB CSV | CAAR | 20 | 472.167; 20.007% | 1/30 (3.3%); [0.006, 0.167] | 1/30 (3.3%); [0.006, 0.167] | 1/30 (3.3%); [0.006, 0.167] | 30/30 (100.0%); [0.886, 1.000] |
| 100 KiB CSV | CAAR | 50 | 2080.533; 50.013% | 28/30 (93.3%); [0.787, 0.982] | 28/30 (93.3%); [0.787, 0.982] | 28/30 (93.3%); [0.787, 0.982] | 22/30 (73.3%); [0.556, 0.858] |

## Paired CAAR outcomes

Counts classify the 30 paired binary outcomes; this describes pairing and does not imply a significance test. Fixed-run channel metrics and adaptive/fixed pre-channel compliance summaries were validated against their respective persisted run records.

| Dataset | Requested dropout | Adaptive success (Wilson) | Fixed success (Wilson) | Paired n | Both | Adaptive only | Fixed only | Neither | Adaptive realized rate mean | Fixed realized rate mean |
|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 KiB CSV | 0 | 1/30 (3.3%); [0.006, 0.167] | 30/30 (100.0%); [0.886, 1.000] | 30 | 1 | 0 | 29 | 0 | 0.000% | 0.000% |
| 1 KiB CSV | 5 | 2/30 (6.7%); [0.018, 0.213] | 29/30 (96.7%); [0.833, 0.994] | 30 | 2 | 0 | 27 | 1 | 5.439% | 5.000% |
| 1 KiB CSV | 20 | 3/30 (10.0%); [0.035, 0.256] | 20/30 (66.7%); [0.488, 0.808] | 30 | 3 | 0 | 17 | 10 | 20.000% | 20.583% |
| 1 KiB CSV | 50 | 6/30 (20.0%); [0.095, 0.373] | 5/30 (16.7%); [0.073, 0.336] | 30 | 5 | 1 | 0 | 24 | 49.365% | 49.083% |
| 10 KiB CSV | 0 | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] | 30 | 0 | 0 | 30 | 0 | 0.000% | 0.000% |
| 10 KiB CSV | 5 | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] | 30 | 0 | 0 | 30 | 0 | 4.744% | 4.967% |
| 10 KiB CSV | 20 | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] | 30 | 0 | 0 | 30 | 0 | 19.506% | 19.850% |
| 10 KiB CSV | 50 | 4/30 (13.3%); [0.053, 0.297] | 2/30 (6.7%); [0.018, 0.213] | 30 | 2 | 2 | 0 | 26 | 50.072% | 50.150% |
| 100 KiB CSV | 0 | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] | 30 | 0 | 0 | 30 | 0 | 0.000% | 0.000% |
| 100 KiB CSV | 5 | 0/30 (0.0%); [0.000, 0.114] | 30/30 (100.0%); [0.886, 1.000] | 30 | 0 | 0 | 30 | 0 | 5.006% | 5.018% |
| 100 KiB CSV | 20 | 1/30 (3.3%); [0.006, 0.167] | 30/30 (100.0%); [0.886, 1.000] | 30 | 1 | 0 | 29 | 0 | 20.007% | 19.998% |
| 100 KiB CSV | 50 | 28/30 (93.3%); [0.787, 0.982] | 22/30 (73.3%); [0.556, 0.858] | 30 | 22 | 6 | 0 | 2 | 50.013% | 49.955% |

## Storage and runtime

Continuous values are mean (sample SD; median; Student-t 95% CI; metric-specific n). The aggregate CSV contains the full metric set. CAAR trial timing is reported for the executed adaptive path; separate fixed-run timing is not exposed. DNA-bit-equivalent storage overhead is `((nucleotideCount * 2 / 8) - originalByteCount) / originalByteCount * 100`; nucleotide expansion is separately `nucleotideCount / originalByteCount`. Coding redundancy is separately `(codedPayloadByteCount - originalByteCount) / originalByteCount * 100`. These assume two bits per encoded nucleotide and byte counts for input/payload; they are not physical DNA synthesis/storage costs.

| Dataset | Method | Requested | Adaptive/standard DNA-bit overhead % | Adaptive/standard coding redundancy % | Fixed DNA-bit overhead % | Fixed coding redundancy % | Encode ms | Decode ms | Recovery ms |
|---|---|---:|---|---|---|---|---|---|---|
| 1 KiB CSV | BASELINE | 0 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 1.377 (SD 1.024; median 1.105; CI [0.995, 1.759]; n=30) | 0.515 (SD 0.759; median 0.300; CI [0.232, 0.798]; n=30) | 2.628 (SD 1.882; median 2.058; CI [1.926, 3.331]; n=30) |
| 1 KiB CSV | BASELINE | 5 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 0.993 (SD 0.311; median 0.994; CI [0.877, 1.109]; n=30) | 0.584 (SD 0.269; median 0.541; CI [0.484, 0.685]; n=30) | 2.367 (SD 0.734; median 2.336; CI [2.093, 2.641]; n=30) |
| 1 KiB CSV | BASELINE | 20 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 0.874 (SD 0.266; median 0.780; CI [0.775, 0.973]; n=30) | 0.575 (SD 0.917; median 0.328; CI [0.233, 0.918]; n=30) | 2.218 (SD 1.373; median 1.721; CI [1.705, 2.730]; n=30) |
| 1 KiB CSV | BASELINE | 50 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 0.713 (SD 0.121; median 0.661; CI [0.668, 0.758]; n=30) | 0.211 (SD 0.165; median 0.296; CI [0.149, 0.272]; n=30) | 1.418 (SD 0.402; median 1.450; CI [1.268, 1.569]; n=30) |
| 1 KiB CSV | FOUNTAIN | 0 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 0.371 (SD 0.411; median 0.231; CI [0.217, 0.524]; n=30) | 0.230 (SD 0.267; median 0.152; CI [0.130, 0.329]; n=30) | 3.453 (SD 1.617; median 2.780; CI [2.849, 4.057]; n=30) |
| 1 KiB CSV | FOUNTAIN | 5 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 0.261 (SD 0.092; median 0.218; CI [0.227, 0.295]; n=30) | 0.185 (SD 0.061; median 0.159; CI [0.162, 0.207]; n=30) | 3.276 (SD 0.933; median 2.938; CI [2.928, 3.624]; n=30) |
| 1 KiB CSV | FOUNTAIN | 20 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 0.222 (SD 0.059; median 0.186; CI [0.200, 0.244]; n=30) | 0.152 (SD 0.058; median 0.134; CI [0.130, 0.174]; n=30) | 3.449 (SD 1.950; median 2.522; CI [2.721, 4.177]; n=30) |
| 1 KiB CSV | FOUNTAIN | 50 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 0.203 (SD 0.058; median 0.176; CI [0.181, 0.224]; n=30) | 0.075 (SD 0.043; median 0.059; CI [0.059, 0.091]; n=30) | 2.592 (SD 0.449; median 2.433; CI [2.424, 2.759]; n=30) |
| 1 KiB CSV | CAAR | 0 | 12.500 (SD 0.000; median 12.500; CI [12.500, 12.500]; n=30) | 12.500 (SD 0.000; median 12.500; CI [12.500, 12.500]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 0.165 (SD 0.070; median 0.144; CI [0.139, 0.191]; n=30) | 0.077 (SD 0.047; median 0.055; CI [0.059, 0.094]; n=30) | 5.196 (SD 1.894; median 4.545; CI [4.489, 5.903]; n=30) |
| 1 KiB CSV | CAAR | 5 | 18.750 (SD 0.000; median 18.750; CI [18.750, 18.750]; n=30) | 18.750 (SD 0.000; median 18.750; CI [18.750, 18.750]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 0.157 (SD 0.052; median 0.141; CI [0.137, 0.176]; n=30) | 0.076 (SD 0.029; median 0.068; CI [0.066, 0.087]; n=30) | 4.932 (SD 1.217; median 4.483; CI [4.477, 5.386]; n=30) |
| 1 KiB CSV | CAAR | 20 | 50.000 (SD 0.000; median 50.000; CI [50.000, 50.000]; n=30) | 50.000 (SD 0.000; median 50.000; CI [50.000, 50.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 0.162 (SD 0.046; median 0.142; CI [0.144, 0.179]; n=30) | 0.248 (SD 0.665; median 0.064; CI [0.000, 0.497]; n=30) | 6.004 (SD 3.014; median 4.984; CI [4.878, 7.129]; n=30) |
| 1 KiB CSV | CAAR | 50 | 162.500 (SD 0.000; median 162.500; CI [162.500, 162.500]; n=30) | 162.500 (SD 0.000; median 162.500; CI [162.500, 162.500]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 0.207 (SD 0.053; median 0.180; CI [0.187, 0.227]; n=30) | 0.068 (SD 0.028; median 0.060; CI [0.058, 0.079]; n=30) | 5.159 (SD 0.521; median 4.955; CI [4.965, 5.354]; n=30) |
| 10 KiB CSV | BASELINE | 0 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 7.298 (SD 1.109; median 7.130; CI [6.884, 7.712]; n=30) | 2.930 (SD 0.633; median 2.646; CI [2.693, 3.166]; n=30) | 16.113 (SD 1.742; median 15.402; CI [15.463, 16.764]; n=30) |
| 10 KiB CSV | BASELINE | 5 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 8.453 (SD 2.453; median 7.431; CI [7.537, 9.369]; n=30) | 2.076 (SD 1.503; median 2.403; CI [1.515, 2.638]; n=30) | 16.174 (SD 3.895; median 15.094; CI [14.719, 17.628]; n=30) |
| 10 KiB CSV | BASELINE | 20 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 7.810 (SD 2.612; median 6.954; CI [6.835, 8.785]; n=30) | 0.448 (SD 0.713; median 0.172; CI [0.182, 0.714]; n=30) | 13.537 (SD 3.669; median 12.557; CI [12.167, 14.907]; n=30) |
| 10 KiB CSV | BASELINE | 50 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 7.320 (SD 2.299; median 6.594; CI [6.461, 8.178]; n=30) | 0.147 (SD 0.038; median 0.140; CI [0.133, 0.161]; n=30) | 11.810 (SD 4.222; median 10.730; CI [10.233, 13.386]; n=30) |
| 10 KiB CSV | FOUNTAIN | 0 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 7.436 (SD 1.228; median 7.099; CI [6.978, 7.895]; n=30) | 2.074 (SD 0.495; median 1.969; CI [1.889, 2.259]; n=30) | 32.121 (SD 2.472; median 31.549; CI [31.198, 33.044]; n=30) |
| 10 KiB CSV | FOUNTAIN | 5 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 8.130 (SD 3.557; median 6.880; CI [6.802, 9.458]; n=30) | 2.133 (SD 0.770; median 1.886; CI [1.846, 2.421]; n=30) | 36.347 (SD 16.814; median 30.765; CI [30.070, 42.625]; n=30) |
| 10 KiB CSV | FOUNTAIN | 20 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 7.643 (SD 3.045; median 6.605; CI [6.506, 8.780]; n=30) | 1.919 (SD 0.956; median 1.576; CI [1.562, 2.276]; n=30) | 33.696 (SD 12.318; median 29.494; CI [29.097, 38.295]; n=30) |
| 10 KiB CSV | FOUNTAIN | 50 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 8.092 (SD 4.361; median 6.373; CI [6.463, 9.720]; n=30) | 0.791 (SD 0.246; median 0.732; CI [0.699, 0.882]; n=30) | 33.122 (SD 13.026; median 29.507; CI [28.258, 37.985]; n=30) |
| 10 KiB CSV | CAAR | 0 | 10.000 (SD 0.000; median 10.000; CI [10.000, 10.000]; n=30) | 10.000 (SD 0.000; median 10.000; CI [10.000, 10.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 3.934 (SD 2.723; median 3.032; CI [2.917, 4.951]; n=30) | 0.672 (SD 0.252; median 0.612; CI [0.578, 0.766]; n=30) | 48.201 (SD 8.876; median 44.947; CI [44.887, 51.515]; n=30) |
| 10 KiB CSV | CAAR | 5 | 18.125 (SD 0.000; median 18.125; CI [18.125, 18.125]; n=30) | 18.125 (SD 0.000; median 18.125; CI [18.125, 18.125]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 4.154 (SD 1.694; median 3.470; CI [3.521, 4.786]; n=30) | 0.667 (SD 0.312; median 0.580; CI [0.550, 0.783]; n=30) | 51.247 (SD 15.457; median 44.560; CI [45.476, 57.018]; n=30) |
| 10 KiB CSV | CAAR | 20 | 47.500 (SD 0.000; median 47.500; CI [47.500, 47.500]; n=30) | 47.500 (SD 0.000; median 47.500; CI [47.500, 47.500]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 4.806 (SD 2.345; median 3.771; CI [3.931, 5.682]; n=30) | 0.623 (SD 0.164; median 0.629; CI [0.562, 0.684]; n=30) | 50.671 (SD 10.959; median 46.681; CI [46.580, 54.763]; n=30) |
| 10 KiB CSV | CAAR | 50 | 160.000 (SD 0.000; median 160.000; CI [160.000, 160.000]; n=30) | 160.000 (SD 0.000; median 160.000; CI [160.000, 160.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 7.790 (SD 2.918; median 6.708; CI [6.701, 8.880]; n=30) | 1.054 (SD 0.482; median 0.905; CI [0.874, 1.234]; n=30) | 64.067 (SD 16.886; median 58.549; CI [57.762, 70.372]; n=30) |
| 100 KiB CSV | BASELINE | 0 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 68.010 (SD 11.582; median 65.844; CI [63.686, 72.334]; n=30) | 29.724 (SD 4.222; median 27.640; CI [28.148, 31.301]; n=30) | 148.277 (SD 15.563; median 144.824; CI [142.467, 154.088]; n=30) |
| 100 KiB CSV | BASELINE | 5 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 74.699 (SD 19.532; median 66.603; CI [67.407, 81.992]; n=30) | 1.623 (SD 0.404; median 1.501; CI [1.472, 1.774]; n=30) | 131.446 (SD 32.343; median 117.727; CI [119.370, 143.521]; n=30) |
| 100 KiB CSV | BASELINE | 20 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 71.979 (SD 13.792; median 67.343; CI [66.830, 77.128]; n=30) | 1.288 (SD 0.259; median 1.188; CI [1.191, 1.385]; n=30) | 122.218 (SD 21.118; median 114.030; CI [114.333, 130.103]; n=30) |
| 100 KiB CSV | BASELINE | 50 | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | 0.000 (SD 0.000; median 0.000; CI [0.000, 0.000]; n=30) | — | — | 75.368 (SD 14.958; median 67.945; CI [69.783, 80.953]; n=30) | 0.893 (SD 0.265; median 0.797; CI [0.794, 0.992]; n=30) | 114.640 (SD 21.478; median 106.105; CI [106.621, 122.660]; n=30) |
| 100 KiB CSV | FOUNTAIN | 0 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 544.680 (SD 64.337; median 522.881; CI [520.658, 568.701]; n=30) | 31.145 (SD 3.056; median 31.412; CI [30.004, 32.286]; n=30) | 784.700 (SD 76.286; median 759.311; CI [756.218, 813.183]; n=30) |
| 100 KiB CSV | FOUNTAIN | 5 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 546.438 (SD 48.809; median 534.279; CI [528.214, 564.661]; n=30) | 28.373 (SD 2.985; median 28.765; CI [27.259, 29.487]; n=30) | 783.117 (SD 57.609; median 768.849; CI [761.608, 804.626]; n=30) |
| 100 KiB CSV | FOUNTAIN | 20 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 568.597 (SD 96.264; median 529.219; CI [532.656, 604.539]; n=30) | 27.074 (SD 4.952; median 25.968; CI [25.225, 28.923]; n=30) | 805.115 (SD 111.056; median 760.354; CI [763.651, 846.580]; n=30) |
| 100 KiB CSV | FOUNTAIN | 50 | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | — | — | 548.931 (SD 54.338; median 527.382; CI [528.643, 569.218]; n=30) | 28.348 (SD 11.153; median 24.961; CI [24.184, 32.512]; n=30) | 789.069 (SD 67.675; median 762.625; CI [763.802, 814.337]; n=30) |
| 100 KiB CSV | CAAR | 0 | 10.062 (SD 0.000; median 10.062; CI [10.062, 10.062]; n=30) | 10.062 (SD 0.000; median 10.062; CI [10.062, 10.062]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 239.458 (SD 25.926; median 233.104; CI [229.778, 249.137]; n=30) | 14.410 (SD 3.374; median 14.803; CI [13.151, 15.670]; n=30) | 1116.161 (SD 68.554; median 1091.774; CI [1090.566, 1141.757]; n=30) |
| 100 KiB CSV | CAAR | 5 | 17.938 (SD 0.000; median 17.938; CI [17.938, 17.938]; n=30) | 17.938 (SD 0.000; median 17.938; CI [17.938, 17.938]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 256.332 (SD 27.231; median 248.310; CI [246.165, 266.499]; n=30) | 14.692 (SD 5.444; median 13.131; CI [12.659, 16.725]; n=30) | 1142.088 (SD 101.771; median 1101.524; CI [1104.091, 1180.086]; n=30) |
| 100 KiB CSV | CAAR | 20 | 47.500 (SD 0.000; median 47.500; CI [47.500, 47.500]; n=30) | 47.500 (SD 0.000; median 47.500; CI [47.500, 47.500]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 331.706 (SD 59.506; median 311.338; CI [309.488, 353.923]; n=30) | 21.575 (SD 7.931; median 20.626; CI [18.614, 24.536]; n=30) | 1237.440 (SD 103.547; median 1204.422; CI [1198.779, 1276.101]; n=30) |
| 100 KiB CSV | CAAR | 50 | 160.000 (SD 0.000; median 160.000; CI [160.000, 160.000]; n=30) | 160.000 (SD 0.000; median 160.000; CI [160.000, 160.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 150.000 (SD 0.000; median 150.000; CI [150.000, 150.000]; n=30) | 596.349 (SD 110.629; median 547.278; CI [555.044, 637.654]; n=30) | 26.518 (SD 5.071; median 26.246; CI [24.625, 28.411]; n=30) | 1639.919 (SD 189.644; median 1562.253; CI [1569.113, 1710.725]; n=30) |

## Anomalies and interpretation

- **Zero-dropout CAAR adaptive recovery is a material anomaly:** all 90 CAAR trials at 0% had zero realized errors. Adaptive success was 1/30 on 1 KiB and 0/30 on 10 KiB and 100 KiB, while fixed success was 30/30 in all three. Adaptive failures are completed algorithm outcomes with reason `INSUFFICIENT_SYMBOLS`; the selected adaptive overhead was the configured minimum 0.1. Follow up before a main experiment; this is not a worker failure.
- FOUNTAIN had 28/30 exact reconstructions at zero dropout for the 1 KiB CSV, and 30/30 for the larger fixtures. The two 1 KiB outcomes were `INSUFFICIENT_SYMBOLS`; these are algorithm outcomes without realized channel errors.
- At 50% dropout, 100 KiB CAAR adaptive was 28/30 versus fixed 22/30; 30-trial pilot intervals are wide and do not establish superiority.
- Equal requested dropout rates do not mean equal realized strand/symbol losses. The report keeps requested and realized conditions separate. Algorithm-level outcomes remain completed trial rows; worker failures and unsupported rows are zero. Retained reason codes are `DECODING_FAILED` for BASELINE and `INSUFFICIENT_SYMBOLS` for FOUNTAIN/CAAR; inspect each trial’s `reasonCode` and `reasonMessage` in the raw exports for condition-level counts.
- Per evaluation, independent validation checked 44 Wilson intervals, 636 Student-t continuous intervals, 636 aggregate metric rows, seed derivation, CSV/JSON identity/config/seeds, hashes, and dashboard/detail/export parity within 1e-12. Combined: 135,049 assertions/checks.
- Memory fields are process-wide heap/RSS deltas, not trial-local allocation or peak memory; garbage collection and concurrent workers can affect them.
- Seed derivation and stored values were independently recomputed; no duplicate evaluation/replay was created outside the approved 1,080-row design, so end-to-end rerun reproducibility was not empirically tested.

## Evidence

- `cmx1wjl6s000fojg8bvg08twx`: [Raw CSV](./track-b/cmx1wjl6s000fojg8bvg08twx/raw-trials.csv) · [Aggregate CSV](./track-b/cmx1wjl6s000fojg8bvg08twx/aggregate.csv) · [Full JSON](./track-b/cmx1wjl6s000fojg8bvg08twx/evaluation.json) · [Configuration](./track-b/cmx1wjl6s000fojg8bvg08twx/evaluation-config.json) · [Validation](./track-b/cmx1wjl6s000fojg8bvg08twx/validation-summary.json) · [Detail summary](./track-b/cmx1wjl6s000fojg8bvg08twx/dashboard-summary.json)
- `cmx1wjld1000hojg83rimapir`: [Raw CSV](./track-b/cmx1wjld1000hojg83rimapir/raw-trials.csv) · [Aggregate CSV](./track-b/cmx1wjld1000hojg83rimapir/aggregate.csv) · [Full JSON](./track-b/cmx1wjld1000hojg83rimapir/evaluation.json) · [Configuration](./track-b/cmx1wjld1000hojg83rimapir/evaluation-config.json) · [Validation](./track-b/cmx1wjld1000hojg83rimapir/validation-summary.json) · [Detail summary](./track-b/cmx1wjld1000hojg83rimapir/dashboard-summary.json)
- `cmx1wjlir000jojg80dzq6h9e`: [Raw CSV](./track-b/cmx1wjlir000jojg80dzq6h9e/raw-trials.csv) · [Aggregate CSV](./track-b/cmx1wjlir000jojg80dzq6h9e/aggregate.csv) · [Full JSON](./track-b/cmx1wjlir000jojg80dzq6h9e/evaluation.json) · [Configuration](./track-b/cmx1wjlir000jojg80dzq6h9e/evaluation-config.json) · [Validation](./track-b/cmx1wjlir000jojg80dzq6h9e/validation-summary.json) · [Detail summary](./track-b/cmx1wjlir000jojg80dzq6h9e/dashboard-summary.json)
- [Combined Track B validation](./track-b/validation-summary.json)
- [Worker monitor](./track-b/worker-monitor.json)
- [Dataset manifest](./dataset-manifest.json)
- [Preflight estimates](./preflight-estimates.json)
