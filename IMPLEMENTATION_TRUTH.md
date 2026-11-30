# Implementation Truth and Limitations

## Audit scope

This is a read-only implementation audit for thesis preparation. It changes no application code, database, migrations, experiment records, or exports. Claims below are based on current source, tests named in the repository, saved reports, and the Phase 5 closeout.

The repository root has no `README.md`. [`client/README.md`](client/README.md) is the existing product guide. It says 73 tests passed; the later [`phase5-closeout-report.md`](phase5-closeout-report.md) reports 79 passed, so the guide's test count is stale.

## Inventory by implementation status

### 1. Fully implemented and tested

| Capability | Verified behavior | Evidence |
|---|---|---|
| Binary-to-DNA mapping and reverse conversion | Maps each two-bit pair to one of A/C/G/T; preserves length/padding metadata; decoder validates chunk indices, offsets, nucleotide/byte/bit lengths and padding. | [`dna.js`](server/src/research/dna.js), [`dna.test.js`](server/test/dna.test.js) |
| Integrity check | Computes SHA-256 and compares both exact size and hash. | [`integrity.js`](server/src/research/integrity.js), callers in [`correction.js`](server/src/research/correction.js) |
| Seeded software channels | Supports substitution, insertion, deletion and whole-strand dropout as configured synthetic events. | [`simulation.js`](server/src/research/simulation.js), [`simulation.test.js`](server/test/simulation.test.js) |
| Sequence-constraint analysis | Reports GC percentage, homopolymer runs, invalid bases/metadata and sequence length. Defaults: GC 40–60%, max homopolymer 3, max sequence length 4096, policy `REPORT`. | [`constraints.js`](server/src/research/constraints.js), [`api.test.js`](server/test/api.test.js) |
| Reed–Solomon coding | GF(256), polynomial `0x11d`, block codewords limited to 255 byte symbols; verifies corrected codeword syndromes and supports known erasure positions. | [`reedSolomon.js`](server/src/research/reedSolomon.js), [`reedSolomon.test.js`](server/test/reedSolomon.test.js) |
| Fountain decoder diagnostics and bounds | Peeling followed by payload-aware sparse GF(2) elimination. Rank is produced only when elimination reaches rank calculation. Full recovery includes payload solution and caller SHA-256 verification. | [`fountain.js`](server/src/research/fountain.js), [`correction.js`](server/src/research/correction.js), [`fountain.test.js`](server/test/fountain.test.js), [`correction.test.js`](server/test/correction.test.js) |
| Persisted evaluation and exports | Validates workload; persists configuration/trials and summaries; supports JSON and CSV exports; evaluation routes scope records to authenticated owner. | [`statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js), [`router.js`](server/src/research/router.js), [`schema.prisma`](server/prisma/schema.prisma), [`statisticalEvaluation.test.js`](server/test/statisticalEvaluation.test.js), [`api.test.js`](server/test/api.test.js) |
| Worker and retry fencing | Database-backed worker claims rows and persists outcomes; stale evaluation attempts are retried up to configured limit, with current attempt count checked before persistence. | [`algorithmRunner.js`](server/src/research/algorithmRunner.js), [`researchWorker.js`](server/src/workers/researchWorker.js), [`workerRecovery.test.js`](server/test/workerRecovery.test.js) |
| Phase 5 closeout isolation | Full server suite passed 79/79 against a disposable PostgreSQL schema; strict synchronous worker assertion retained. | [`phase5-closeout-report.md`](phase5-closeout-report.md), [`server/test/run-isolated-tests.js`](server/test/run-isolated-tests.js) |

“Tested” here means supported by the checked-in tests or named closeout verification. It does not mean formal verification or proof of correctness for all inputs and environments.

### 2. Implemented with limitations

#### Channels and methods

The statistical-evaluation support map is defined in [`statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js):

| Method | Evaluation support | Interpretation / limitation |
|---|---|---|
| BASELINE | SUBSTITUTION, INSERTION, DELETION, DROPOUT | Applies synthetic channel events and attempts uncorrected decode. It is a control, not an error-correcting code. |
| REED_SOLOMON | SUBSTITUTION | Evaluation path simulates per-nucleotide substitutions, then decodes byte symbols. The direct run API also supports known byte-symbol erasures. No insertion/deletion synchronization correction; mixed unknown errors plus erasures are not implemented. |
| FOUNTAIN | DROPOUT | Encodes XOR symbols and simulates independent whole-symbol dropout. Does not correct nucleotide substitution, insertion, or deletion. |
| CAAR | DROPOUT | Selects redundancy then executes the Fountain path, alongside a fixed-overhead branch. Same channel seed is used, but different encoded lengths can create different realized loss counts. |

Unsupported method/channel combinations remain explicit `UNSUPPORTED` rows. At zero requested rate the evaluator treats any method/channel combination as supported, since no corruption is requested.

Reed–Solomon's implementation uses a GF(256) codeword with parity length `r`; its conventional supported correction budgets are up to `floor(r/2)` unknown symbol errors or up to `r` known erasures. Do not suggest simultaneous mixed correction from these paths.

#### Hybrid Fountain decoder

The decoder first peels degree-one equations; if symbols remain unresolved, it may form a residual equation system and perform bounded sparse elimination. It does not count rank by itself as successful recovery: it solves payloads, reconstructs the original byte length, then recovery success depends on SHA-256 verification.

| Limit | Current cap | Scope |
|---|---:|---|
| Input size | 10 MiB | Fountain input validation |
| Symbol size | 4096 bytes | Fountain symbol validation |
| Residual source variables | 256 | Early stop after peeling stalls |
| Residual equations | 512 | Before elimination |
| Coefficient entries | 32,768 | Before and during elimination |
| Row-XOR operations | 16,384 | Elimination/solution work |
| Estimated elimination workspace | 4 MiB | Estimated additional decoder elimination workspace, not total worker/process memory |
| Persisted unresolved source indices | at most 128 | The total unresolved count is separate; index list can be truncated |

When the 256-variable limit stops decoding before elimination, residual equation count, coefficient count, rank, and later elimination diagnostics may be unavailable. A missing rank is not a rank-deficient outcome.

#### Biological constraints

GC and homopolymer checks analyze current sequences; the code does not redesign or re-encode sequences to meet constraints. `REPORT` records violations; `REJECT` is available for selected workflows. Statistical evaluation forces/report-only behavior for its evaluation configuration. These checks are simplified sequence-composition constraints, not a wet-lab feasibility assessment.

#### CAAR

- `CURRENT` is the default and calls the existing selector:

  ```text
  R = clamp(minimumOverhead + safetyFactor * p/(1-p),
            minimumOverhead, maximumOverhead)
  ```

- `DECODER_AWARE` is opt-in. It compares the CURRENT formula's selected overhead to fixed overhead, estimates `K = ceil(fileSize/symbolSize)`, `E = ceil(K*(1+R))`, and expected received symbols `E*(1-p)`. A candidate is structurally feasible when expected received symbols are at least K. For `K > 256`, if CURRENT is below fixed overhead and fixed passes that expected-count check, fixed overhead is selected as a fallback. If both candidates fail the expected-count check, it returns `NO_FEASIBLE_CONFIGURATION`.
- Fixed overhead is a fallback candidate, not a minimum. Adaptive overhead is not forced to 1.5.
- The candidate check does not calculate an actual Fountain degree graph, residual equation matrix, rank, or decoder-outcome probability. It uses expected received count as a coarse filter and the 256 residual-variable cap as a policy threshold. It does not guarantee successful peeling, elimination, or recovery.
- The Phase 5 report found no `NO_FEASIBLE_CONFIGURATION` outcomes. At 100 KiB and 0–20% dropout, the fixed fallback avoided the observed residual-variable cap in the tested trials; this is evidence for those fixtures/configurations only.
- The API accepts and persists `CURRENT` and `DECODER_AWARE`, and malformed modes are rejected. The current research dashboard has no calibration-mode selector and omits the option from its evaluation payload, so UI-submitted evaluations use default `CURRENT`.

Evidence: [`caar.js`](server/src/research/caar.js), [`correction.js`](server/src/research/correction.js), [`statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js), [`ResearchPage.jsx`](client/src/pages/ResearchPage.jsx), [`caar.test.js`](server/test/caar.test.js), [`statisticalEvaluation.test.js`](server/test/statisticalEvaluation.test.js), and [`phase5-controlled-caar-pilot-report.md`](pilot-results/phase5-controlled-caar-pilot-report.md).

#### Statistical and runtime measurements

- Binary metrics use Wilson score 95% intervals.
- Continuous means use Student-t 95% intervals where at least two observations exist; the implementation records median, min/max, standard deviation, and metric-specific sample counts.
- Paired binary CAAR differences are reported as paired counts and a point difference; no confidence interval is estimated. Do not use the continuous Student-t interval implementation for paired binary outcomes.
- Seeds pair dataset, condition, and trial index across methods. Same seed and requested dropout probability do not imply identical dropped-symbol counts when encoded lengths differ.
- Heap/RSS measurements are process-wide before/after deltas, not trial-local allocations or peak memory; they can be affected by GC and concurrent jobs.
- Evaluation wall time includes queue/worker delays and is not the same as algorithm compute time. Phase 5 TXT-100K CURRENT wall time included an interruption/recovery interval.

Evidence: [`evaluationStatistics.js`](server/src/research/evaluationStatistics.js), [`statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js), [`phase5-controlled-caar-pilot-report.md`](pilot-results/phase5-controlled-caar-pilot-report.md), and [`phase5-closeout-report.md`](phase5-closeout-report.md).

#### Architecture and security boundaries

The system has a React/Vite client, Express/Node API, PostgreSQL/Prisma persistence, a separate Node worker, and private local file storage. Research APIs authenticate with the shared JWT mechanism and query resources with owner IDs; files are not served from the public asset directory. Upload validation limits size to 10 MiB and checks extension/MIME/signature or text content for supported types. These are implementation facts, not a complete security certification.

Limitations documented by the project include in-memory multipart buffering, in-memory rate-limit state, local filesystem storage unsuitable for multi-host deployment without shared storage, incomplete production queue/resource controls, and outstanding general algorithm-run stale recovery. The Phase 5 closeout's test isolation is a temporary PostgreSQL schema in the same database, not a separate database service.

Evidence: [`client/README.md`](client/README.md), [`router.js`](server/src/research/router.js), [`fileValidation.js`](server/src/research/fileValidation.js), [`storage.js`](server/src/research/storage.js), [`schema.prisma`](server/prisma/schema.prisma), and [`phase5-closeout-report.md`](phase5-closeout-report.md).

### 3. Experimental / prototype

| Capability | Truth |
|---|---|
| CAAR adaptive redundancy | A proposed research policy and selectable comparison against fixed overhead. It is not a validated standard, does not have a proven universal optimum, and must not be described as superior. |
| DECODER_AWARE calibration | An opt-in deterministic two-candidate heuristic informed by expected received symbols and a coarse residual-variable boundary; not a full decoder workload simulator. |
| DNA storage | Software representation of bytes as A/C/G/T strings. There is no physical DNA synthesis, storage, sequencing, or molecular-level recovery. |
| Biological validity | Sequence properties are measured/reported or can be rejected; constraint-aware encoding is not implemented. |
| Performance evaluation | Software timings and process-wide memory deltas under the observed environment. These are not laboratory throughput, deployment capacity, or peak memory guarantees. |

### 4. Not implemented

- Physical oligo synthesis, molecular storage, sequencing, or laboratory validation.
- Correction of insertions/deletions and their synchronization effects by the coding decoders.
- Reed–Solomon mixed unknown-error/known-erasure correction.
- A biological channel model with correlated errors, synthesis/sequencing context, quality scores, PCR effects, or laboratory variance.
- A constrained sequence encoder that guarantees GC/homopolymer limits while preserving code properties.
- A comprehensive workload estimator of Fountain degree graphs, peeling completion, residual rank, or recovery probability for CAAR candidates.
- A DECODER_AWARE selector in the current frontend evaluation form.
- Production-grade multi-host file storage, shared distributed rate limiting, hard per-job CPU/time/memory controls, and all operational queue safeguards.
- Empirical DNA cost/density/retention measurement.

## Metrics: units must remain distinct

The statistical evaluator defines:

```text
DNA bit-equivalent storage overhead (%) =
  ((nucleotideCount * 2 / 8 - originalByteCount) / originalByteCount) * 100

nucleotide expansion factor =
  nucleotideCount / originalByteCount

coding redundancy overhead (%) =
  ((codedPayloadByteCount - originalByteCount) / originalByteCount) * 100
```

The first assumes two bits per nucleotide. It is not physical storage cost. Nucleotide expansion is a count ratio. Coding redundancy measures added coded payload bytes. Do not merge these into one “storage overhead” without stating the exact formula. Some single-run result fields use a different nucleotide-count-based `storageOverhead`; quote the exact field and formula from its export if used.

## Verified test and operations evidence

The closeout reports: complete isolated server suite **79 passed, 0 failed, 0 skipped**; focused CAAR/statistical tests **19 passed, 0 failed**; frontend production build passed; Prisma validation and migration status passed (9 migrations, up to date); frontend Oxlint exited 0 with two existing React-effect warnings; `git diff --check` passed. No server ESLint script/dependency was available. These are Phase 5 closeout results, not checks rerun during this read-only audit.

The full test file inventory is under [`server/test/`](server/test/). The README's latest test count is stale at 73 and should be updated only after confirming current test suite changes and check status.

## Evidence map

- Core encoding, simulation, constraints, algorithms: [`server/src/research/`](server/src/research/)
- API, persistence and exports: [`server/src/research/router.js`](server/src/research/router.js), [`server/prisma/schema.prisma`](server/prisma/schema.prisma)
- Dashboard: [`client/src/pages/ResearchPage.jsx`](client/src/pages/ResearchPage.jsx)
- Tests: [`server/test/`](server/test/)
- Pilot and closeout reports: [`pilot-results/`](pilot-results/), [`phase5-closeout-report.md`](phase5-closeout-report.md)

