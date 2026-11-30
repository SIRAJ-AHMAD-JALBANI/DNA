# Research Results Inventory

## Status and interpretation

This inventory reports saved software experiments and verification. It is not a new experiment or a reanalysis of raw rows. “Success” means an observed outcome in the cited trials, not a theoretical recovery probability. Experiments with different fixtures, trial counts, channel setup, or decoder state must not be pooled.

The detailed source reports and exports remain the authoritative evidence:

- [`pilot-results/`](pilot-results/)
- [`pilot-results/phase5-controlled-caar-pilot-exports/`](pilot-results/phase5-controlled-caar-pilot-exports/)
- [`phase5-closeout-report.md`](phase5-closeout-report.md)

## Dataset identity used by corrected studies and Phase 5

The corrected Track A/B and Phase 5 report identify these same six fixture bytes by SHA-256. The “KiB” labels are nominal; actual sizes differ.

| Fixture | Bytes | SHA-256 |
|---|---:|---|
| TXT-1K | 1,070 | `9a6993fbea0bd826b701eaf4e84e03b98e74624ed6945a8584e35c9da0ec7f49` |
| CSV-1K | 1,079 | `aa721f0261a44c227c0d2b91c9b0502e653b501bb5704e4a4cc32ffab0945ddb` |
| TXT-10K | 10,290 | `090425fa4090165ead48e8b554d6c39d839892775c4a200cccf3ba074f2be57a` |
| CSV-10K | 10,298 | `69e9681cf826fb6ce9b9c32039f8a7b6852a20b6f70c26bab687ee3b04832b4c` |
| TXT-100K | 102,486 | `c8a0065957825ddd6b549ffd01558e6d57bcf0b7be95a195fe9b864ce4c18d1d` |
| CSV-100K | 102,491 | `e6f6a07f3497b97f9630c13e3a3296b08c7e29d7b3fe71d0db0de48b6b4098ad` |

## Experiment chronology and disposition

### 1. Initial smoke evaluation

Evidence: [`pilot-results/cmx1v65d300031155ktssix9o/evaluation-config.json`](pilot-results/cmx1v65d300031155ktssix9o/evaluation-config.json).

- Evaluation `cmx1v65d300031155ktssix9o`; 48-byte fixture; master seed `20261129`; five trials per method/condition; substitution 0%, 1%, 5%; methods BASELINE, REED_SOLOMON, FOUNTAIN, CAAR.
- 60 rows planned: 40 completed and 20 unsupported. The unsupported rows are expected for the methods/channels not supported by the evaluator.
- Treat as smoke/pipeline evidence only; it is not comparable to the later six-fixture, 30-trial pilots.

### 2. Initial Track A and Track B

Evidence: [`track-a-report.md`](pilot-results/track-ab-20261129-1832/track-a-report.md) and [`track-b-report.md`](pilot-results/track-ab-20261129-1832/track-b-report.md).

| Track | Evaluation IDs | Design | Row totals | Disposition |
|---|---|---|---:|---|
| Initial A | `cmx1vw9ez000dojg8mprnx2v7` | TXT fixtures at nominal 1/10/100 KiB; BASELINE and Reed–Solomon; substitution 0%, 0.25%, 1%, 5%; 30 trials; seed `20261129`; RS parity 16 | 720 | Superseded for headline analysis by corrected-fixture Track A. |
| Initial B | `cmx1wjl6s000fojg8bvg08twx`, `cmx1wjld1000hojg83rimapir`, `cmx1wjlir000jojg80dzq6h9e` | CSV fixtures at nominal 1/10/100 KiB; BASELINE, FOUNTAIN, CAAR; dropout 0/5/20/50%; 30 trials; seed `20261129`; symbol size 64; fixed/Fountain 1.5; CAAR 0.1–5, safety 1.5 | 1,080 | Superseded by corrected-fixture Track B. |

These were completed exploratory runs, but their fixture identities/configurations differ from later corrected versions. Preserve as historical evidence; do not merge them with corrected Track A/B.

### 3. Corrected full-suite Track A and Track B

Evidence: [`track-a-report.md`](pilot-results/track-ab-fullsuite-corrected-20261129-1933/track-a-report.md) and [`track-b-report.md`](pilot-results/track-ab-fullsuite-corrected-20261129-1933/track-b-report.md).

| Track | Evaluation IDs | Design | Row totals | Main evidence |
|---|---|---|---:|---|
| Corrected A | `cmx1y0k3o000dpu205u857mt2`, `cmx1y17de000fpu20mvlmff6y` | Six verified TXT/CSV fixtures; BASELINE and Reed–Solomon; substitution 0%, 0.25%, 1%, 5%; 30 trials; seed `20261129`; RS parity 16 | 1,440 | At 0% all six fixtures had 30/30 exact recovery for both methods. RS at 0.25% ranged 17/30 to 30/30 depending on fixture; at 1%, most cells were 0/30 but CSV-1K was 2/30; at 5%, all reported cells were 0/30. These are sample observations. |
| Corrected B | `cmx1ymbb7000hpu20lhtwgbj0`, `cmx1ymbhg000jpu205zis66f1`, `cmx1ymbn1000lpu20839poyby`, `cmx1z786k000npu20t7d3rqob`, `cmx1z78bn000ppu20qt4a32vt`, `cmx2u1tel0001g8vhh0f3h0oo` | Six verified TXT/CSV fixtures; BASELINE, FOUNTAIN, CAAR; dropout 0/5/20/50%; 30 trials; seed `20261129`; symbol size 64; fixed/Fountain 1.5; CAAR 0.1–5, safety 1.5 | 2,160 | Fountain and CAAR outcomes vary by file size and dropout; the report preserves adaptive/fixed outcomes separately. For example, 100K CAAR adaptive was 0/30 at 0% on both files while fixed was 30/30. At 50%, results varied (e.g., TXT-100K adaptive 28/30 and fixed 17/30; CSV-100K adaptive 29/30 and fixed 22/30). |

All rows in these corrected reports completed, with no worker-failed or unsupported trials. The reports include per-condition results and raw/aggregate exports; do not pool all 2,160 Track B rows to claim one global performance rate because file size, dropout, and method differ.

### 4. Legacy-excluded evaluations

Evidence: [`legacy-excluded-report.md`](pilot-results/track-ab-fullsuite-corrected-20261129-1933/legacy-excluded-report.md).

Evaluation IDs `cmx1xpyhq000d33q1kxirnfyy` and `cmx1xqtnl000f33q1o7t9k8m4`; 720 rows each, 1,440 total. The report states these used fixtures rejected for opaque pseudorandom tails. Their records and exports are preserved, but they are explicitly excluded from corrected-track analysis. Never relabel these records as corrected data.

### 5. Small diagnostic micro-run

Evidence: [`diagnostic-analysis.json`](pilot-results/diagnostic-micro-20261130/diagnostic-analysis.json).

- Fountain evaluation `cmx2wgevp0003l5hyyd8j20pv`; CAAR evaluation `cmx2x0aq70005l5hy3y3ikl08`; each 20 rows, 10 trials per method at 0% dropout, 1,091-byte diagnostic TXT fixture.
- Fountain was 10/10 exact and recovered 18/18 symbols in all ten trials. This did not reproduce a prior Fountain anomaly; it does not rule out earlier failures.
- CAAR selected adaptive `R=0.1`; adaptive recovery was 0/10, while fixed `R=1.5` recovered 9/10. One fixed trial failed despite all 45 symbols being received.
- Diagnostic and underpowered; do not use as a general performance claim.

### 6. Post-hybrid Track B evaluation

Evidence: [`final-report.md`](pilot-results/phase3-hybrid-track-b-20261130/final-report.md).

Configuration: six verified fixtures; BASELINE, FOUNTAIN, CAAR; dropout 0%, 5%, 20%, 50%; 30 trials per method/condition; master seed `20261130`; symbol size 64; fixed/Fountain overhead 1.5; CAAR 0.1–5, safety 1.5; GC 40–60%, max homopolymer 3.

| Dataset | Evaluation ID | Rows | FOUNTAIN exact recovery at 0/5/20/50% | CAAR adaptive at 0/5/20/50% | CAAR fixed at 0/5/20/50% |
|---|---|---:|---|---|---|
| TXT-1K | `cmx2zk8ml0007l5hyu1spco2z` | 360 | 30/30, 30/30, 30/30, 24/30 | 19/30, 20/30, 27/30, 24/30 | 30/30, 30/30, 30/30, 20/30 |
| CSV-1K | `cmx2zk92l0009l5hyqzfc72hf` | 360 | 30/30, 30/30, 30/30, 24/30 | 20/30, 18/30, 21/30, 27/30 | 30/30, 30/30, 30/30, 23/30 |
| TXT-10K | `cmx2zk99s000bl5hyol4jbkah` | 360 | 30/30, 30/30, 30/30, 29/30 | 30/30, 29/30, 30/30, 30/30 | 30/30 all conditions |
| CSV-10K | `cmx2zk9iq000dl5hyc02pfqe6` | 360 | 30/30 all conditions | 29/30, 29/30, 30/30, 30/30 | 30/30 all conditions |
| TXT-100K | `cmx303zdf000fl5hyjq0fq90k` | 360 | 30/30, 30/30, 30/30, 18/30 | 0/30, 0/30, 0/30, 28/30 | 30/30, 30/30, 30/30, 17/30 |
| CSV-100K | `cmx303zt5000hl5hyt3e6qksv` | 360 | 30/30, 30/30, 30/30, 17/30 | 0/30, 0/30, 0/30, 30/30 | 30/30, 30/30, 30/30, 18/30 |

All six evaluations completed 360/360 rows. The report attributes many 100K high-dropout Fountain failures to decoder resource caps; at low dropout, adaptive CAAR had resource-limit exits while fixed recovered. These results motivated investigation but are not the Phase 5 CURRENT-versus-DECODER_AWARE comparison. Different trial count and study purpose prohibit pooling.

### 7. Phase 4 CAAR calibration investigation

Evidence: [`phase4-caar-calibration-investigation.md`](pilot-results/phase4-caar-calibration-investigation.md).

This is an evidence audit and design rationale based principally on Phase 3 trials, not a separate large evaluation. It identified a 100K decoder failure mode: peeling stalled, unresolved source variables exceeded the 256 cap, and the decoder returned before residual equations/elimination/rank were calculated. Therefore rank was unavailable, not established deficient. It recommended a separate opt-in decoder-aware candidate while preserving CURRENT and avoiding an unmeasured formula change.

### 8. Phase 5 controlled paired CAAR pilot

Evidence: [`phase5-controlled-caar-pilot-report.md`](pilot-results/phase5-controlled-caar-pilot-report.md) and 24 JSON/CSV files in [`phase5-controlled-caar-pilot-exports/`](pilot-results/phase5-controlled-caar-pilot-exports/).

Design: six verified datasets × two modes × three methods × four dropout rates × ten trials = 1,440 completed rows; 120 rows per evaluation; zero worker-failed, unsupported, or incomplete rows. Master seed `20261130`; symbol size 64 bytes; fixed/Fountain overhead 1.5; CAAR min 0.1, max 5, safety 1.5; GC 40–60%; maximum homopolymer 3.

All 12 evaluation IDs:

| Dataset | Mode | Evaluation ID |
|---|---|---|
| TXT-1K | CURRENT | `cmx33817q0001lbm2cyfksjwm` |
| TXT-1K | DECODER_AWARE | `cmx3381bt0003lbm2oc8ok8ki` |
| CSV-1K | CURRENT | `cmx3381fa0005lbm2di7ta53w` |
| CSV-1K | DECODER_AWARE | `cmx33u7p70007lbm2c244bd8i` |
| TXT-10K | CURRENT | `cmx33u7yh0009lbm2gxajo87j` |
| TXT-10K | DECODER_AWARE | `cmx33u88v000blbm2kfxavxd3` |
| CSV-10K | CURRENT | `cmx33u8hf000dlbm2tnwds9tw` |
| CSV-10K | DECODER_AWARE | `cmx33u8tg000flbm2maqgt2rd` |
| TXT-100K | CURRENT | `cmx34eoiz000hlbm2ixs7ineq` |
| TXT-100K | DECODER_AWARE | `cmx34eosf000jlbm2n7hvl37z` |
| CSV-100K | CURRENT | `cmx34ep1o000llbm21zrbzpfd` |
| CSV-100K | DECODER_AWARE | `cmx34ep9m000nlbm2a3jkmvxf` |

For each paired row, the mode-independent seed key uses master seed, dataset SHA-256, condition, and trial index; method contributes to algorithm seed. Export reconciliation verified 720/720 method-level seed pairs and all 240 CAAR mode pairs. Pairing is by same seed/requested probability, not equal realized loss counts where encoded lengths differ.

#### Paired CAAR outcomes by fixture and requested dropout

Cells show `CURRENT adaptive/fixed; DECODER_AWARE adaptive/fixed; paired both-success/CURRENT-only/DECODER_AWARE-only/both-failed`. Each component is successes out of 10. SHA-256 verification matched every successful recovery.

| Fixture | Dropout | CURRENT adaptive/fixed | DECODER_AWARE adaptive/fixed | Paired both/C-only/DA-only/neither |
|---|---:|---|---|---|
| TXT-1K | 0% | 6/10, 10/10 | 6/10, 10/10 | 6/0/0/4 |
| TXT-1K | 5% | 6/10, 10/10 | 6/10, 10/10 | 6/0/0/4 |
| TXT-1K | 20% | 10/10, 10/10 | 10/10, 10/10 | 10/0/0/0 |
| TXT-1K | 50% | 7/10, 6/10 | 7/10, 6/10 | 7/0/0/3 |
| CSV-1K | 0% | 6/10, 10/10 | 6/10, 10/10 | 6/0/0/4 |
| CSV-1K | 5% | 8/10, 10/10 | 8/10, 10/10 | 8/0/0/2 |
| CSV-1K | 20% | 8/10, 10/10 | 8/10, 10/10 | 8/0/0/2 |
| CSV-1K | 50% | 8/10, 7/10 | 8/10, 7/10 | 8/0/0/2 |
| TXT-10K | 0% | 10/10, 10/10 | 10/10, 10/10 | 10/0/0/0 |
| TXT-10K | 5% | 10/10, 10/10 | 10/10, 10/10 | 10/0/0/0 |
| TXT-10K | 20% | 10/10, 10/10 | 10/10, 10/10 | 10/0/0/0 |
| TXT-10K | 50% | 10/10, 10/10 | 10/10, 10/10 | 10/0/0/0 |
| CSV-10K | 0% | 9/10, 10/10 | 9/10, 10/10 | 9/0/0/1 |
| CSV-10K | 5% | 10/10, 10/10 | 10/10, 10/10 | 10/0/0/0 |
| CSV-10K | 20% | 10/10, 10/10 | 10/10, 10/10 | 10/0/0/0 |
| CSV-10K | 50% | 10/10, 10/10 | 10/10, 10/10 | 10/0/0/0 |
| TXT-100K | 0% | 0/10, 10/10 | 10/10, 10/10 | 0/0/10/0 |
| TXT-100K | 5% | 0/10, 10/10 | 10/10, 10/10 | 0/0/10/0 |
| TXT-100K | 20% | 0/10, 10/10 | 10/10, 10/10 | 0/0/10/0 |
| TXT-100K | 50% | 8/10, 4/10 | 8/10, 4/10 | 8/0/0/2 |
| CSV-100K | 0% | 0/10, 10/10 | 10/10, 10/10 | 0/0/10/0 |
| CSV-100K | 5% | 0/10, 10/10 | 10/10, 10/10 | 0/0/10/0 |
| CSV-100K | 20% | 0/10, 10/10 | 10/10, 10/10 | 0/0/10/0 |
| CSV-100K | 50% | 10/10, 7/10 | 10/10, 7/10 | 10/0/0/0 |

At 100K and 0–20%, DECODER_AWARE selected the fixed R=1.5 candidate for all trials. CURRENT selected the formula-derived lower overhead, and its adaptive branch exited at the 256 residual-variable limit in all 60 trials across the two fixtures and three conditions. At 50%, both selected R=1.6 and had identical paired adaptive outcomes. At 1K/10K, selection and adaptive outcomes matched between modes. The full report contains baseline/Fountain results, actual dropout, decoder diagnostics, and decode-time medians/maxima.

Paired binary confidence intervals were not estimated; the observed paired categories and differences are exploratory with ten trials per cell. Do not use an ordinary Student-t interval for these paired binary outcomes.

### 9. Phase 5 reliability closeout

Evidence: [`phase5-closeout-report.md`](phase5-closeout-report.md).

- The API test race was fixed using a disposable PostgreSQL schema; the strict trial-count assertion remained unchanged.
- Full server suite: 79 passed, 0 failed, 0 skipped; focused CAAR/statistical tests: 19 passed.
- Frontend build, Prisma validation/status, frontend Oxlint, and diff check passed as reported there.
- Database remained 35 evaluations / 10,540 trials, with zero nonterminal evaluations. The 12 Phase 5 evaluations and 1,440 rows remained unchanged.
- The exact historical process-level cause of the old port-4000/4001 discrepancy remains unproven. Current checked-in API behavior was verified for both modes.
- This was reliability verification, not a new research experiment.

## Cross-study methodology facts

- The current evaluator's trial cap is 1,000 rows per evaluation. Smoke and all listed pilots stayed within it by using separate evaluations where needed.
- The supported simulated channel errors are substitution, insertion, deletion, and dropout, but coding-method support is narrower: RS substitution (plus direct API known erasures), Fountain/CAAR dropout only, and BASELINE as an uncorrected control.
- Successful recovery must be distinguished from decoder completion. Hash-verified recovery is the strongest implemented exactness criterion.
- DNA bit-equivalent overhead, nucleotide expansion, and coding redundancy are distinct quantities. State formulas and units explicitly.
- Memory deltas are process-wide and not peak decoder memory. Evaluation runtime is wall time, potentially including queue delay and restarts.
- No listed result measures physical DNA synthesis, storage, or sequencing.

## Recommended use in thesis

1. Use corrected Track A/B to describe the initial multi-size substitution/dropout pipeline behavior.
2. Use Phase 3 and Phase 4 to explain the bounded hybrid decoder and why the CAAR calibration question arose.
3. Use Phase 5 as the only explicitly paired CURRENT-versus-DECODER_AWARE mode comparison.
4. Keep initial/superseded and legacy-excluded results in a transparent audit note or appendix, not in a pooled headline analysis.
5. Use the closeout for process/test/data-integrity facts, not algorithm-performance results.
