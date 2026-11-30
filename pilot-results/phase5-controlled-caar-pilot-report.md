# Phase 5 — Controlled Paired CAAR Calibration Pilot

**Status: completed; exploratory only.** Findings describe these six fixtures, seeds, selector and decoder limits; they are not recovery guarantees or a claim of CAAR superiority.

## 1. Executive summary

- Completed 12 evaluations and 1,440 trials (6 datasets × 2 explicit modes; 120 trials per evaluation). All 1,440 rows completed; 0 worker-failed or unsupported trials.
- Successful baseline, Fountain, adaptive-CAAR and fixed-CAAR recoveries were checked against original SHA-256. All successful outcomes verified.
- Seeds paired across CURRENT and DECODER_AWARE for all 720 corresponding method-level rows (240 CAAR pairs). At 1 KiB and 10 KiB, the selector chose identical redundancy and paired CAAR outcomes matched. At 100 KiB, decoder-aware chose the 1.5 fixed fallback for 0%, 5% and 20% in every trial; both 100 KiB files then recovered 10/10 adaptive trials in those conditions. CURRENT adaptive CAAR recovered 0/10 there due to the residual-variable resource cap.
- At 50%, both modes selected 1.6 and paired adaptive outcomes were unchanged: TXT-100K 8/10 and CSV-100K 10/10. Fixed CAAR at 50% recovered 4/10 and 7/10, respectively.
- These pilot observations support further testing of the opt-in fallback at large K and low dropout; 10 trials per cell do not establish superiority or universal improvement.

## 2. Preflight and configuration

The six existing dataset records and stored bytes were verified via authenticated API metadata and SHA-256 calculation. The first API instance on port 4000 did not normalize/persist CAAR calibration mode; no evaluations were created through it. Preflight stopped, and the checked-in source was run on port 4001. Both explicit modes were preserved by request normalization and produced expected estimates: 720 rows per mode across six datasets, or 120 per single-dataset evaluation. Each evaluation was submitted via the supported API and stayed below the 1,000-row cap.

Exact settings: methods BASELINE, FOUNTAIN, CAAR; dropout 0%, 5%, 20%, 50%; 10 trials; master seed 20261130; symbol size 64 bytes; Fountain/fixed overhead 1.5; CAAR minimum 0.1, maximum 5, safety factor 1.5; GC 40–60%; maximum homopolymer 3. CURRENT and DECODER_AWARE were explicit. No formula or decoder limit changed.

Persisted evaluation configuration, trial configuration/details and exports show the chosen mode. Adaptive and fixed CAAR outcomes and hashes remain separate. No-feasible decisions are classified as NO_FEASIBLE_CONFIGURATION (none occurred). Resource diagnostics appear in JSON and CSV details.

Decoder-aware trial details include both candidates' encoded/expected-received counts, structural feasibility flags and fallback choice. CURRENT persists its mode and selected/fixed overhead, but does not serialize a candidate-feasibility object or explicit fallback=false field. Those CURRENT feasibility values are therefore not reconstructed or inferred here.

## 3. Verified datasets

| Dataset | Dataset ID | Actual bytes | SHA-256 |
|---|---|---:|---|
| TXT-1K | cmx1xzz8s0001pu209wowwmrj | 1070 | 9a6993fbea0bd826b701eaf4e84e03b98e74624ed6945a8584e35c9da0ec7f49 |
| CSV-1K | cmx1xzz9y0003pu202u4bzx9n | 1079 | aa721f0261a44c227c0d2b91c9b0502e653b501bb5704e4a4cc32ffab0945ddb |
| TXT-10K | cmx1xzzao0005pu20lcss9mkl | 10290 | 090425fa4090165ead48e8b554d6c39d839892775c4a200cccf3ba074f2be57a |
| CSV-10K | cmx1xzzbd0007pu20o9933nfk | 10298 | 69e9681cf826fb6ce9b9c32039f8a7b6852a20b6f70c26bab687ee3b04832b4c |
| TXT-100K | cmx1xzzcd0009pu20kfyo4xmz | 102486 | c8a0065957825ddd6b549ffd01558e6d57bcf0b7be95a195fe9b864ce4c18d1d |
| CSV-100K | cmx1xzzdd000bpu2080pmyebi | 102491 | e6f6a07f3497b97f9630c13e3a3296b08c7e29d7b3fe71d0db0de48b6b4098ad |

## 4. Evaluation IDs and runtime

Evaluation runtime is persisted startedAt-to-completedAt wall time. Across all 12, median was 18.19 s and maximum was 3206.96 s. TXT-100K CURRENT includes the worker/API interruption and recovery interval and is not representative compute time; see §11.

| Dataset | Mode | Evaluation ID | Planned | Completed | Failed | Unsupported | Runtime (s) |
|---|---|---|---:|---:|---:|---:|---:|
| TXT-1K | CURRENT | cmx33817q0001lbm2cyfksjwm | 120 | 120 | 0 | 0 | 7.22 |
| TXT-1K | DECODER_AWARE | cmx3381bt0003lbm2oc8ok8ki | 120 | 120 | 0 | 0 | 6.90 |
| CSV-1K | CURRENT | cmx3381fa0005lbm2di7ta53w | 120 | 120 | 0 | 0 | 6.76 |
| CSV-1K | DECODER_AWARE | cmx33u7p70007lbm2c244bd8i | 120 | 120 | 0 | 0 | 17.09 |
| TXT-10K | CURRENT | cmx33u7yh0009lbm2gxajo87j | 120 | 120 | 0 | 0 | 25.32 |
| TXT-10K | DECODER_AWARE | cmx33u88v000blbm2kfxavxd3 | 120 | 120 | 0 | 0 | 16.68 |
| CSV-10K | CURRENT | cmx33u8hf000dlbm2tnwds9tw | 120 | 120 | 0 | 0 | 16.33 |
| CSV-10K | DECODER_AWARE | cmx33u8tg000flbm2maqgt2rd | 120 | 120 | 0 | 0 | 19.30 |
| TXT-100K | CURRENT | cmx34eoiz000hlbm2ixs7ineq | 120 | 120 | 0 | 0 | 3206.96 |
| TXT-100K | DECODER_AWARE | cmx34eosf000jlbm2n7hvl37z | 120 | 120 | 0 | 0 | 122.40 |
| CSV-100K | CURRENT | cmx34ep1o000llbm21zrbzpfd | 120 | 120 | 0 | 0 | 100.42 |
| CSV-100K | DECODER_AWARE | cmx34ep9m000nlbm2a3jkmvxf | 120 | 120 | 0 | 0 | 117.80 |

## 5. Paired design

Channel seeds derive from master seed, dataset SHA-256, condition key and trial index; algorithm seeds additionally include method. Calibration mode is not part of either key. Export checks confirmed matching channel and algorithm seeds for the same dataset/method/dropout/index across modes (720/720). BASELINE and FOUNTAIN controls therefore retain the same configuration and seeds. Pairing holds seeds and requested probability constant, not an identical number of dropped symbols: encoded equation counts differ with CAAR overhead, so realized dropout is recorded separately in each trial. The paired comparison below uses adaptive CAAR; fixed branch results are also shown.

## 6. Results by dataset and dropout

Success values are out of 10; SHA values give successful recoveries whose recovered hash matched the source. Parentheses after baseline/Fountain show mean actual dropout rate. CAAR cells show adaptive / fixed successes and SHA checks, selected adaptive overhead, and mean adaptive actual dropout. Paired order is both succeed / CURRENT-only / DECODER_AWARE-only / both fail, followed by paired difference.

| Dataset | Requested | BASELINE | FOUNTAIN | CAAR CURRENT (adaptive / fixed) | CAAR DECODER_AWARE (adaptive / fixed) | Paired both/C-only/DA-only/neither; Δ pp |
|---|---:|---|---|---|---|---|
| TXT-1K | 0% | 10/10 (10/10 SHA); 0.0% | 10/10 (10/10 SHA); 0.0% | 6/10 (6/10 SHA) / 10/10 (10/10 SHA); R=0.1000; actual 0.0% | 6/10 (6/10 SHA) / 10/10 (10/10 SHA); R=0.1000, fallback 0/10; actual 0.0% | 6/0/0/4; +0 pp |
| TXT-1K | 5% | 7/10 (7/10 SHA); 15.0% | 10/10 (10/10 SHA); 4.7% | 6/10 (6/10 SHA) / 10/10 (10/10 SHA); R=0.1789; actual 4.8% | 6/10 (6/10 SHA) / 10/10 (10/10 SHA); R=0.1789, fallback 0/10; actual 4.8% | 6/0/0/4; +0 pp |
| TXT-1K | 20% | 7/10 (7/10 SHA); 15.0% | 10/10 (10/10 SHA); 19.5% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.4750; actual 19.6% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.4750, fallback 0/10; actual 19.6% | 10/0/0/0; +0 pp |
| TXT-1K | 50% | 2/10 (2/10 SHA); 55.0% | 7/10 (7/10 SHA); 49.5% | 7/10 (7/10 SHA) / 6/10 (6/10 SHA); R=1.6000; actual 50.0% | 7/10 (7/10 SHA) / 6/10 (6/10 SHA); R=1.6000, fallback 0/10; actual 50.0% | 7/0/0/3; +0 pp |
| CSV-1K | 0% | 10/10 (10/10 SHA); 0.0% | 10/10 (10/10 SHA); 0.0% | 6/10 (6/10 SHA) / 10/10 (10/10 SHA); R=0.1000; actual 0.0% | 6/10 (6/10 SHA) / 10/10 (10/10 SHA); R=0.1000, fallback 0/10; actual 0.0% | 6/0/0/4; +0 pp |
| CSV-1K | 5% | 10/10 (10/10 SHA); 0.0% | 10/10 (10/10 SHA); 6.0% | 8/10 (8/10 SHA) / 10/10 (10/10 SHA); R=0.1789; actual 5.2% | 8/10 (8/10 SHA) / 10/10 (10/10 SHA); R=0.1789, fallback 0/10; actual 5.2% | 8/0/0/2; +0 pp |
| CSV-1K | 20% | 8/10 (8/10 SHA); 10.0% | 10/10 (10/10 SHA); 16.5% | 8/10 (8/10 SHA) / 10/10 (10/10 SHA); R=0.4750; actual 15.4% | 8/10 (8/10 SHA) / 10/10 (10/10 SHA); R=0.4750, fallback 0/10; actual 15.4% | 8/0/0/2; +0 pp |
| CSV-1K | 50% | 2/10 (2/10 SHA); 65.0% | 7/10 (7/10 SHA); 51.4% | 8/10 (8/10 SHA) / 7/10 (7/10 SHA); R=1.6000; actual 51.1% | 8/10 (8/10 SHA) / 7/10 (7/10 SHA); R=1.6000, fallback 0/10; actual 51.1% | 8/0/0/2; +0 pp |
| TXT-10K | 0% | 10/10 (10/10 SHA); 0.0% | 10/10 (10/10 SHA); 0.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.1000; actual 0.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.1000, fallback 0/10; actual 0.0% | 10/0/0/0; +0 pp |
| TXT-10K | 5% | 5/10 (5/10 SHA); 5.5% | 10/10 (10/10 SHA); 4.9% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.1789; actual 5.2% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.1789, fallback 0/10; actual 5.2% | 10/0/0/0; +0 pp |
| TXT-10K | 20% | 0/10 (0/10 SHA); 19.1% | 10/10 (10/10 SHA); 20.4% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.4750; actual 20.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.4750, fallback 0/10; actual 20.0% | 10/0/0/0; +0 pp |
| TXT-10K | 50% | 0/10 (0/10 SHA); 53.6% | 10/10 (10/10 SHA); 51.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.6000; actual 51.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.6000, fallback 0/10; actual 51.0% | 10/0/0/0; +0 pp |
| CSV-10K | 0% | 10/10 (10/10 SHA); 0.0% | 10/10 (10/10 SHA); 0.0% | 9/10 (9/10 SHA) / 10/10 (10/10 SHA); R=0.1000; actual 0.0% | 9/10 (9/10 SHA) / 10/10 (10/10 SHA); R=0.1000, fallback 0/10; actual 0.0% | 9/0/0/1; +0 pp |
| CSV-10K | 5% | 4/10 (4/10 SHA); 9.1% | 10/10 (10/10 SHA); 5.4% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.1789; actual 5.6% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.1789, fallback 0/10; actual 5.6% | 10/0/0/0; +0 pp |
| CSV-10K | 20% | 2/10 (2/10 SHA); 17.3% | 10/10 (10/10 SHA); 20.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.4750; actual 19.5% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=0.4750, fallback 0/10; actual 19.5% | 10/0/0/0; +0 pp |
| CSV-10K | 50% | 0/10 (0/10 SHA); 44.5% | 10/10 (10/10 SHA); 49.9% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.6000; actual 49.9% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.6000, fallback 0/10; actual 49.9% | 10/0/0/0; +0 pp |
| TXT-100K | 0% | 10/10 (10/10 SHA); 0.0% | 10/10 (10/10 SHA); 0.0% | 0/10 (0/10 SHA) / 10/10 (10/10 SHA); R=0.1000; actual 0.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.5000, fallback 10/10; actual 0.0% | 0/0/10/0; +100 pp |
| TXT-100K | 5% | 0/10 (0/10 SHA); 4.9% | 10/10 (10/10 SHA); 4.8% | 0/10 (0/10 SHA) / 10/10 (10/10 SHA); R=0.1789; actual 4.8% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.5000, fallback 10/10; actual 4.8% | 0/0/10/0; +100 pp |
| TXT-100K | 20% | 0/10 (0/10 SHA); 19.7% | 10/10 (10/10 SHA); 19.9% | 0/10 (0/10 SHA) / 10/10 (10/10 SHA); R=0.4750; actual 19.7% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.5000, fallback 10/10; actual 19.9% | 0/0/10/0; +100 pp |
| TXT-100K | 50% | 0/10 (0/10 SHA); 48.5% | 6/10 (6/10 SHA); 50.2% | 8/10 (8/10 SHA) / 4/10 (4/10 SHA); R=1.6000; actual 50.2% | 8/10 (8/10 SHA) / 4/10 (4/10 SHA); R=1.6000, fallback 0/10; actual 50.2% | 8/0/0/2; +0 pp |
| CSV-100K | 0% | 10/10 (10/10 SHA); 0.0% | 10/10 (10/10 SHA); 0.0% | 0/10 (0/10 SHA) / 10/10 (10/10 SHA); R=0.1000; actual 0.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.5000, fallback 10/10; actual 0.0% | 0/0/10/0; +100 pp |
| CSV-100K | 5% | 0/10 (0/10 SHA); 5.3% | 10/10 (10/10 SHA); 5.0% | 0/10 (0/10 SHA) / 10/10 (10/10 SHA); R=0.1789; actual 5.0% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.5000, fallback 10/10; actual 5.0% | 0/0/10/0; +100 pp |
| CSV-100K | 20% | 0/10 (0/10 SHA); 18.1% | 10/10 (10/10 SHA); 20.3% | 0/10 (0/10 SHA) / 10/10 (10/10 SHA); R=0.4750; actual 20.2% | 10/10 (10/10 SHA) / 10/10 (10/10 SHA); R=1.5000, fallback 10/10; actual 20.3% | 0/0/10/0; +100 pp |
| CSV-100K | 50% | 0/10 (0/10 SHA); 48.1% | 6/10 (6/10 SHA); 50.1% | 10/10 (10/10 SHA) / 7/10 (7/10 SHA); R=1.6000; actual 50.1% | 10/10 (10/10 SHA) / 7/10 (7/10 SHA); R=1.6000, fallback 0/10; actual 50.1% | 10/0/0/0; +0 pp |

All row-level encoded/received/source counts where applicable, actual dropout, decoder time, selected redundancy, hashes and diagnostics are preserved in the exports. BASELINE does not run the hybrid Fountain decoder, so Fountain-specific decoder diagnostics do not apply to it.

## 7. Decoder resource outcomes

The tuples are resource-limit failures / rank-deficient / unresolved / NO_FEASIBLE_CONFIGURATION (out of 10). CAAR columns distinguish adaptive and fixed branches. Rank is reported only when elimination computes it.

| Dataset | Dropout | FOUNTAIN | CURRENT CAAR adaptive | CURRENT CAAR fixed | DECODER_AWARE adaptive | DECODER_AWARE fixed |
|---|---:|---:|---:|---:|---:|---:|
| TXT-1K | 0% | 0/0/0/0 | 0/4/4/0 | 0/0/0/0 | 0/4/4/0 | 0/0/0/0 |
| TXT-1K | 5% | 0/0/0/0 | 0/4/4/0 | 0/0/0/0 | 0/4/4/0 | 0/0/0/0 |
| TXT-1K | 20% | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| TXT-1K | 50% | 0/3/3/0 | 0/3/3/0 | 0/4/4/0 | 0/3/3/0 | 0/4/4/0 |
| CSV-1K | 0% | 0/0/0/0 | 0/4/4/0 | 0/0/0/0 | 0/4/4/0 | 0/0/0/0 |
| CSV-1K | 5% | 0/0/0/0 | 0/2/2/0 | 0/0/0/0 | 0/2/2/0 | 0/0/0/0 |
| CSV-1K | 20% | 0/0/0/0 | 0/2/2/0 | 0/0/0/0 | 0/2/2/0 | 0/0/0/0 |
| CSV-1K | 50% | 0/3/3/0 | 0/2/2/0 | 0/3/3/0 | 0/2/2/0 | 0/3/3/0 |
| TXT-10K | 0% | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| TXT-10K | 5% | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| TXT-10K | 20% | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| TXT-10K | 50% | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| CSV-10K | 0% | 0/0/0/0 | 0/1/1/0 | 0/0/0/0 | 0/1/1/0 | 0/0/0/0 |
| CSV-10K | 5% | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| CSV-10K | 20% | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| CSV-10K | 50% | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| TXT-100K | 0% | 0/0/0/0 | 10/0/10/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| TXT-100K | 5% | 0/0/0/0 | 10/0/10/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| TXT-100K | 20% | 0/0/0/0 | 10/0/10/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| TXT-100K | 50% | 4/0/4/0 | 2/0/2/0 | 6/0/6/0 | 2/0/2/0 | 6/0/6/0 |
| CSV-100K | 0% | 0/0/0/0 | 10/0/10/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| CSV-100K | 5% | 0/0/0/0 | 10/0/10/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| CSV-100K | 20% | 0/0/0/0 | 10/0/10/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| CSV-100K | 50% | 4/0/4/0 | 0/0/0/0 | 3/0/3/0 | 0/0/0/0 | 3/0/3/0 |

All observed early 100 KiB resource failures were MAX_RESIDUAL_SOURCE_VARIABLES (limit 256), reached after peeling and before elimination. Diagnostics correctly say eliminationAttempted=false; rank, residual equation count and coefficient-entry count are unavailable/null; row-XOR and elimination-workspace values are zero. These failures are not measured rank deficiencies. No 100 KiB failure first exceeded the residual-equation, coefficient-entry, row-XOR or elimination-workspace cap.

The reported elimination-workspace estimate is decoder-scoped and must not be interpreted as total worker/process memory.

Both 100 KiB files have K=ceil(bytes/64)=1,602. CURRENT adaptive CAAR at 0/5/20% had 10/10 resource exits per condition and 0/10 recovery. DECODER_AWARE selected R=1.5 as fixed fallback in all 10 trials for each cell; adaptive recovery was 10/10 for each. The 100 KiB CURRENT residual-variable observed ranges at 0/5/20% were TXT: 1,284–1,499 / 1,085–1,459 / 383–1,300; CSV: 1,265–1,446 / 1,058–1,450 / 836–1,372. All exceeded 256. At 50%, TXT had 2/10 CAAR adaptive and 4/10 Fountain resource exits; CSV had none for CAAR and 4/10 for Fountain. The TXT CAAR failures had 678–771 residual variables. CSV CAAR recovered 10/10 at 50% in both modes. Rank was unavailable for early exits.

At 50%, current redundancy was R=1.6, already above the 1.5 fixed candidate, so the selector did not fallback; paired outcomes were identical. Fixed CAAR at 50% was less reliable than adaptive (TXT 4/10 vs 8/10; CSV 7/10 vs 10/10). More redundancy can change residual workload, but neither increased overhead nor expected received symbols guarantees recovery.

## 8. Decode-time summaries

Median / maximum milliseconds over 10 trials. B=BASELINE, F=FOUNTAIN, C-A=CAAR adaptive; the CAAR timing metric is adaptive top-level decode time. Fixed-branch decode time is not separately exposed by the current trial export and is not inferred.

| Dataset | Dropout | CURRENT B / F / C-A median/max ms | DECODER_AWARE B / F / C-A median/max ms |
|---|---:|---|---|
| TXT-1K | 0% | B 0.78/2.99; F 0.39/2.38; C-A 0.30/3.49 | B 0.50/2.14; F 0.26/0.40; C-A 0.18/0.32 |
| TXT-1K | 5% | B 0.46/1.23; F 0.29/3.49; C-A 0.24/0.27 | B 0.49/5.59; F 0.31/0.45; C-A 0.20/3.37 |
| TXT-1K | 20% | B 0.47/8.33; F 0.31/1.56; C-A 0.26/0.34 | B 0.50/0.80; F 0.31/0.51; C-A 0.19/0.41 |
| TXT-1K | 50% | B 0.08/0.35; F 0.24/0.65; C-A 0.18/0.32 | B 0.09/0.78; F 0.21/0.43; C-A 0.21/0.30 |
| CSV-1K | 0% | B 0.58/0.81; F 0.31/0.35; C-A 0.22/0.31 | B 1.47/16.24; F 1.06/7.78; C-A 0.53/1.12 |
| CSV-1K | 5% | B 0.55/0.66; F 0.23/0.40; C-A 0.19/0.59 | B 1.18/11.16; F 0.80/6.57; C-A 0.53/0.75 |
| CSV-1K | 20% | B 0.62/1.06; F 0.29/0.37; C-A 0.32/0.74 | B 1.02/4.97; F 0.85/4.60; C-A 0.58/2.17 |
| CSV-1K | 50% | B 0.07/0.43; F 0.20/0.41; C-A 0.24/0.40 | B 0.09/0.96; F 0.79/2.94; C-A 0.56/4.90 |
| TXT-10K | 0% | B 10.77/53.87; F 6.46/17.76; C-A 12.74/85.45 | B 6.51/11.18; F 3.74/6.64; C-A 10.53/19.42 |
| TXT-10K | 5% | B 3.95/24.98; F 6.20/17.63; C-A 16.16/32.24 | B 3.01/9.07; F 3.85/5.36; C-A 7.88/11.74 |
| TXT-10K | 20% | B 0.40/1.09; F 4.21/6.74; C-A 9.29/24.13 | B 0.40/0.92; F 3.40/4.47; C-A 8.48/18.61 |
| TXT-10K | 50% | B 0.29/0.42; F 6.95/17.10; C-A 9.45/19.83 | B 0.28/0.56; F 8.07/12.21; C-A 8.43/16.57 |
| CSV-10K | 0% | B 5.43/8.35; F 4.03/5.63; C-A 7.90/12.11 | B 5.63/10.70; F 5.17/13.03; C-A 9.63/15.46 |
| CSV-10K | 5% | B 0.58/6.84; F 3.46/5.38; C-A 7.86/12.46 | B 0.61/6.06; F 3.30/5.32; C-A 6.61/41.06 |
| CSV-10K | 20% | B 0.50/10.05; F 3.31/7.34; C-A 8.98/14.50 | B 0.53/9.41; F 4.02/6.17; C-A 10.80/23.32 |
| CSV-10K | 50% | B 0.33/0.61; F 8.97/19.94; C-A 9.08/20.08 | B 0.34/0.57; F 8.23/15.84; C-A 8.30/17.04 |
| TXT-100K | 0% | B 125.95/345.70; F 114.11/232.33; C-A 51.71/107.42 | B 49.71/71.59; F 36.92/41.22; C-A 35.60/42.71 |
| TXT-100K | 5% | B 2.59/5.57; F 53.89/128.26; C-A 38.76/55.60 | B 2.00/9.59; F 33.23/44.82; C-A 33.00/43.64 |
| TXT-100K | 20% | B 1.69/2.61; F 30.32/60.05; C-A 32.15/141.16 | B 1.86/2.79; F 29.38/38.98; C-A 27.99/48.36 |
| TXT-100K | 50% | B 1.14/1.49; F 39.30/48.01; C-A 36.23/75.67 | B 1.62/1.88; F 39.31/56.03; C-A 31.83/79.67 |
| CSV-100K | 0% | B 42.08/51.58; F 33.29/38.09; C-A 13.80/23.71 | B 40.20/58.80; F 32.06/38.32; C-A 30.13/34.87 |
| CSV-100K | 5% | B 2.15/3.56; F 31.91/34.37; C-A 16.53/37.30 | B 2.32/3.18; F 32.43/48.44; C-A 35.40/50.38 |
| CSV-100K | 20% | B 2.09/2.89; F 28.42/38.39; C-A 21.64/28.66 | B 1.96/2.94; F 27.18/48.09; C-A 31.45/46.75 |
| CSV-100K | 50% | B 1.33/2.63; F 26.04/56.33; C-A 29.13/49.42 | B 1.26/1.59; F 34.90/46.17; C-A 31.66/62.71 |

## 9. Export reconciliation

Retrieved full JSON trials and raw CSV trials exports for all 12 IDs. Every JSON and CSV has 120 data rows: 40 per method and 10 per dropout. Reconciled all 144 method×condition aggregate groups to raw records, including completed/failed counts, success totals and separate adaptive/fixed CAAR totals. Compared each CSV metricsJson/detailsJson cell with its JSON trial; all matched. Verified dataset and recovery hashes, explicit modes, and decoder diagnostics. All 240 CAAR pairs and all 720 method-level seed pairs matched.

Exports are saved at pilot-results/phase5-controlled-caar-pilot-exports/ as evaluation-id.trials.json and evaluation-id.trials.csv.

## 10. Statistical limitations

Ten trials per cell and two fixtures per nominal file size are exploratory. Paired binary outcomes are reported as discordant/concordant counts and paired differences; no ordinary Student-t interval was used. Persisted summaries mark the paired binary interval as not estimated. These observations do not establish CAAR superiority, guaranteed recovery probability, or universal performance improvement.

## 11. Failures and operational status

- All planned rows completed: 0 worker-failed, 0 unsupported, 0 incomplete. Decoder resource exits remain visible above and in trial diagnostics; no pilot row was replaced with a new trial.
- The local tool session was interrupted once. TXT-100K CURRENT trial index 0, BASELINE, dropout 5% was RUNNING at interruption and resumed by the existing stale-attempt recovery path. Persisted attemptCount is 2. It ended as a completed trial with the normal decoding-failure outcome, not a worker failure. This interruption explains the 3,206.96-second evaluation wall duration.
- Database before: 23 evaluations / 9,100 trials / 0 nonterminal evaluations. After: 35 / 10,540 / 0. Net change is exactly 12 pilot evaluations and 1,440 rows. No historical evaluation/export was edited; no schema or migration change.
- The temporary API on port 4001 was healthy during processing and stopped after export verification. The worker stopped after all evaluations completed. Final worker/API status: stopped. No dataset duplicates or additional pilot evaluations were created.
- Full server suite was run while the pilot worker was active: 78 passed / 1 failed. The failure was the API test's synchronous trial-count assertion racing the active worker, which claimed queued test rows before the test's own loop. The focused CAAR/statistical/API suite passed 29/29 before pilot worker execution. The test race did not alter historical evaluations; final database delta exactly matches the pilot.

## 12. Conclusion and next step

For the 100 KiB fixtures at 0–20% dropout, the decoder-aware fallback avoided the observed residual-variable stop in 60/60 adaptive trials across both files and yielded 60/60 SHA-verified recoveries; CURRENT achieved 0/60. At 50%, paired modes selected the same R=1.6 and stayed paired: TXT had 8 both-success / 2 both-fail; CSV had 10 both-success. These are sample outcomes, not inferential guarantees. At 1 KiB and 10 KiB, the mode did not change selection or paired recovery.

Recommendation: keep DECODER_AWARE opt-in. Before considering a default change, seek approval for a follow-up with more independent seeds and additional payload fixtures, preserving paired seeds and first-limit diagnostics. Do not change the selector formula or decoder limits based on this pilot alone.

## Final checklist

- Deliverables: this report and 24 JSON/CSV full exports.
- Narrow preflight code changes: server/src/research/correction.js retains explicit no-feasible classification and assumptions; server/src/research/statisticalEvaluation.js preserves calibration selection per CAAR trial and no-feasible reason; server/test/api.test.js and server/test/statisticalEvaluation.test.js cover persistence/export and the explicit result. Existing CAAR formula and decoder limits unchanged.
- Tests: focused 29 passed / 0 failed; full suite 78 passed / 1 failed due the concurrent-worker race above. No frontend or Prisma migration operation was needed.
- Database: +12 evaluations / +1,440 trial rows only; no schema change and historical records/exports unchanged.
- Worker and temporary API stopped; nonterminal evaluation count is zero.
- Additional experiments: none beyond the planned 1,440 pilot rows.
