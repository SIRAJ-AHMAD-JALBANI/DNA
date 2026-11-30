# Chapter 6 — Implementation

## 6.1 Implementation scope

DNA-Store is implemented as an educational and research web application with a simulated DNA-storage workflow. The implementation accepts files, maps data and coded symbols to nucleotide strings, analyzes sequence constraints, simulates selected error channels, runs correction and decoding routines, verifies recovered bytes, and persists trial outputs.

The implementation does not include physical DNA synthesis, molecular storage, sequencing, or laboratory validation. The term “DNA sequence” in this chapter refers to a software string over A, C, G, and T.

This chapter documents behavior found in source and the saved Phase 5 reports. Planned features and research recommendations are not presented as implemented components.

## 6.2 Technology stack and process architecture

The client uses React and Vite. The server is a Node.js application using Express. PostgreSQL is accessed through Prisma, and a separate Node.js worker processes queued algorithm runs and evaluation trials. Original and recovered file bytes are managed by a local private-storage helper. The API and worker share the server-side research modules and database models.

The server package declares Express, Prisma Client, PostgreSQL support, JWT, bcrypt, upload middleware, schema validation, and content sanitization dependencies. The client package declares React, React DOM, React Router, Vite, and Oxlint. Exact runtime versions for Node.js, PostgreSQL, operating system, and production infrastructure were not established in the experiment reports. **[EVIDENCE REQUIRED]** Record those versions from deployment or experiment logs if available.

The operational split is significant: the API accepts and validates requests and persists jobs, while the independent worker executes queued jobs. Evaluation time therefore includes queue and worker scheduling effects when measured from evaluation start to completion; it is not equivalent to decoder CPU time.

**Internal evidence note.** Dependency declarations are in [`server/package.json`](server/package.json) and [`client/package.json`](client/package.json). API initialization and worker startup are in [`server/src/index.js`](server/src/index.js) and [`server/src/workers/researchWorker.js`](server/src/workers/researchWorker.js).

## 6.3 Frontend and research dashboard

The research workspace is implemented in [`client/src/pages/ResearchPage.jsx`](client/src/pages/ResearchPage.jsx). It checks the current authenticated session, loads the research dashboard, and provides workflows for uploading datasets, encoding/decoding, channel simulations, algorithm runs, and statistical evaluations. Evaluation controls include dataset selection, method selection, channel types, requested error percentages, trial count, master seed, Reed–Solomon parity, Fountain symbol size and overhead, and CAAR minimum/maximum overhead and safety factor.

The evaluation form sends its payload to the workload-estimate endpoint before allowing submission. It displays the server's planned-row and unsupported-row estimates. Saved evaluations can be inspected and the UI has controls for raw-trial CSV, aggregate CSV, and trials-plus-summary JSON exports.

The current evaluation form does **not** include a CAAR calibration-mode field. It therefore uses the backend's `CURRENT` default. The API normalizer accepts an explicit `DECODER_AWARE` option, and the Phase 5 evaluations used that supported API path. Do not describe the dashboard as exposing a mode choice.

The individual algorithm-run form and the statistical evaluation form are distinct user interfaces. Algorithm runs expose direct experiment settings; statistical evaluations plan reproducible multi-trial rows and store summaries and exports.

**Internal evidence note.** Dashboard state, payload construction, and export controls are in [`ResearchPage.jsx`](client/src/pages/ResearchPage.jsx). The report explaining API mode validation/persistence is [`phase5-closeout-report.md`](phase5-closeout-report.md).

## 6.4 API authentication, validation, and ownership boundaries

The API signs and verifies JWTs using `JWT_SECRET`. On login, an approved account receives a `dna_token` cookie with `HttpOnly`, `SameSite=Lax`, a seven-day lifetime, and the `Secure` attribute in production. Password verification uses bcrypt. Research routes independently verify the cookie token, derive the user identifier from its subject, and attach that identifier to the request.

Research experiment lookups use the public experiment ID together with the authenticated owner ID. Evaluation estimates and creation query only experiments owned by the requesting user. Evaluation reads and exports similarly query by evaluation owner and public ID. File downloads first resolve an owned experiment and then retrieve the associated private file. The database schema relates users, experiments, uploaded files, and evaluations and includes owner indexes.

Uploads pass through size, extension, MIME, and content/signature validation. The research upload middleware uses in-memory multipart buffering with a 10 MiB file limit. Local file storage validates generated storage keys and writes under private storage directories; those files are not served from the public web root. These implementation boundaries do not constitute a complete security audit or production deployment guarantee.

Documented operational limitations include memory pressure from in-memory uploads, in-memory rate-limit state, local filesystem storage not suitable for multi-host operation without shared storage, and incomplete production queue/resource controls. **[SUPERVISOR CONFIRMATION REQUIRED]** Decide how much security and deployment detail belongs in the thesis given that the project has not undergone a comprehensive security review.

**Internal evidence note.** Authentication is in [`server/src/auth.js`](server/src/auth.js) and [`server/src/index.js`](server/src/index.js). Research ownership, upload validation, storage, and download routes are in [`server/src/research/router.js`](server/src/research/router.js). Upload validation and local storage are in [`fileValidation.js`](server/src/research/fileValidation.js) and [`storage.js`](server/src/research/storage.js).

## 6.5 Database design and persistence

Prisma models separate uploaded experiments, encoding jobs, sequence chunks, channel simulations, algorithm runs, statistical evaluations, trial rows, recovery results, and performance/correction metrics.

| Model | Implementation role |
|---|---|
| `User` | Account, role, and ownership relation. |
| `ResearchExperiment` | User-owned research dataset/workspace and relations to encoding, recovery, simulation, and algorithm records. |
| `UploadedFile` | Original file name/type, byte size, SHA-256, upload status, owner, and private storage key. |
| `EncodingJob` | Baseline encoding state, mapping/configuration, original lengths, padding, chunk count, constraint report, and timing. |
| `DNAChunk` | Indexed nucleotide string and offset/length metadata plus per-chunk constraint fields. |
| `ErrorSimulation` and `ErrorSimulationChunk` | Seed, requested channel settings, aggregate counts, and corrupted sequence/chunk outcomes. |
| `AlgorithmRun` | One-off algorithm-run configuration, status, statistics, success/failure reason, hashes, timing, and recovered-file key. |
| `ResearchEvaluation` | Evaluation owner, normalized configuration, workload, planned/status counts, summary JSON, and lifecycle timestamps. |
| `EvaluationTrial` | Dataset/method/condition/trial index, deterministic seeds, attempt count, status, hashes, metrics JSON, details JSON, and timestamps. |
| `CorrectionAttempt` and `PerformanceMetric` | Per-codeword correction outcomes and named measurements for an algorithm run. |
| `RecoveryResult` | Baseline recovery outcome, source/recovered sizes and hashes, time, and recovered-file key. |

Uniqueness constraints prevent duplicate trial combinations within an evaluation and duplicate chunk indices within an encoding job. JSON fields retain evolving evaluation configuration, trial metrics, detailed diagnostics, and summaries without a separate relational column for every measurement. The schema describes database persistence; file bytes remain in local storage rather than in these JSON fields.

The checked-in schema and migration directory contain nine migrations as reported by the Phase 5 closeout. This chapter does not claim that migrations or records were changed during thesis drafting.

**Internal evidence note.** Model definitions and relations are in [`server/prisma/schema.prisma`](server/prisma/schema.prisma); migration files are under [`server/prisma/migrations/`](server/prisma/migrations/).

## 6.6 Upload and baseline DNA encoding/decoding

The upload route validates the file, computes SHA-256, writes the original bytes to private local storage, and creates the experiment, `UploadedFile`, and pending `EncodingJob` records. The supported upload types are TXT, PDF, PNG, JPG/JPEG, CSV, and ZIP, with a 10 MiB limit. Text inputs receive UTF-8/control-character validation; binary formats use file signatures where applicable.

The baseline encoder maps each byte to four nucleotides using the two-bit table in Chapter 5 and splits the resulting sequence into chunks. It records chunk order, sequence identifier, nucleotide offsets/lengths, byte ranges, padding, and total lengths. On decode, it validates the chunk sequence and metadata before converting each nucleotide back to two bits, reassembling complete bytes, and checking the declared length. The API's recovery path compares the recovered bytes with the original using size and SHA-256.

The baseline path and the error-correcting paths are not identical implementations. The former stores `DNAChunk` rows for an encoding job. Reed–Solomon and Fountain create coded byte/symbol representations for their algorithm runs and evaluations; those symbols are mapped to nucleotides for simulation, constraint analysis, and previews. This distinction avoids implying that every statistical trial persists a complete nucleotide matrix.

**Internal evidence note.** Upload and encode/decode endpoints are in [`server/src/research/router.js`](server/src/research/router.js). Conversion is in [`server/src/research/dna.js`](server/src/research/dna.js), binary conversion helper in [`binary.js`](server/src/research/binary.js), and exact hash verification in [`integrity.js`](server/src/research/integrity.js).

## 6.7 Biological constraint analysis

`constraints.js` validates configuration, checks sequence alphabet and metadata, computes GC percentage, locates homopolymer runs longer than the configured maximum, and summarizes sequence compliance. The defaults are 40–60% GC, maximum homopolymer length 3, and maximum sequence length 4096. Policy may be `REPORT` or `REJECT` in supported workflows.

The analyzer reports existing sequence properties; it is not a constrained encoder. In statistical evaluations the normalized policy is `REPORT`, and encoded sequences are accumulated into compliance counts. A constraint failure is not evidence that a physical synthesis failed, and passing these checks does not prove synthesis feasibility.

**Internal evidence note.** [`server/src/research/constraints.js`](server/src/research/constraints.js), its API integration in [`router.js`](server/src/research/router.js), and constraint coverage in [`server/test/api.test.js`](server/test/api.test.js).

## 6.8 Channel simulation

The baseline simulator accepts unique selections from substitution, insertion, deletion, and dropout, with rates from 0 to 1 and a validated integer seed. One seeded pseudo-random generator is used for the configured ordered chunks. Dropout is tested once per chunk; for a retained chunk, deletion is sampled before substitution and insertion after each retained base.

The Reed–Solomon experiment uses a separate coded-symbol channel helper. Its substitution mode changes individual nucleotides in each byte-symbol codeword and counts affected symbols, bit changes, and nucleotide changes. Its direct erasure mode corrupts selected byte symbols while retaining the known erasure positions for the decoder.

Fountain dropout removes whole encoded symbols according to a seeded random stream. The trial records encoded, received, dropped, and source-symbol counts. The same requested dropout probability does not ensure the same actual dropout count across methods or CAAR branches because each can encode a different number of symbols.

The simulation does not create biologically correlated errors and does not model insertions/deletions in the coded decoders. Statistical-evaluation support is narrower than the simulator's channel inventory: Reed–Solomon is included for substitution; Fountain and CAAR for dropout; BASELINE is an uncorrected control for the channel types. Direct Reed–Solomon erasure support is not part of that evaluation support map.

**Internal evidence note.** [`server/src/research/simulation.js`](server/src/research/simulation.js), [`correction.js`](server/src/research/correction.js), and the method/channel constants in [`statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js).

## 6.9 Reed–Solomon implementation

The Reed–Solomon implementation operates over GF(256), with primitive polynomial `0x11d` and codeword length at most 255 symbols. Data are partitioned into blocks sized to leave the configured parity length. The encoder forms a systematic codeword: source data remain in the leading positions and parity is computed using the generator polynomial.

The decoder calculates syndromes. For unknown errors it derives an error locator and error locations; for known erasures it receives validated erasure positions. It solves for error magnitudes, applies corrections, and verifies that all codeword syndromes are zero before returning the data portion. The outer experiment concatenates decoded blocks, trims to the original length, and verifies the exact source bytes by SHA-256.

With parity length \(r\), code-theoretic correction capacity implemented for the separate modes is at most \(\lfloor r/2\rfloor\) unknown symbol errors or \(r\) known erasures. The implementation does not combine these budgets into a mixed-error/erasure decoder. Insertions and deletions are unsupported because they alter sequence alignment and are not represented in this codeword decoder.

**Internal evidence note.** Encoder and decoder are in [`server/src/research/reedSolomon.js`](server/src/research/reedSolomon.js); channel and experiment integration are in [`server/src/research/correction.js`](server/src/research/correction.js); unit tests are in [`server/test/reedSolomon.test.js`](server/test/reedSolomon.test.js).

## 6.10 Fountain encoder and hybrid decoder

The Fountain encoder calculates \(K=\lceil B/S\rceil\), pads the final source symbol to \(S\) bytes, and creates \(E=\max(K,\lceil K(1+R)\rceil)\) encoded symbols. A robust-soliton distribution with default \(c=0.1\) and \(\delta=0.05\) supplies degrees; a seeded generator selects source indices. Each encoded payload is the XOR of its selected source symbols.

The decoder validates metadata and symbol payloads, then performs iterative peeling. If peeling stalls with at most 256 unresolved source variables, it collects residual equations and checks equation count, coefficient entries, and estimated additional elimination memory before sparse GF(2) elimination. It counts row-XOR and payload-XOR work, computes rank only after elimination reaches that stage, and classifies rank-deficient or inconsistent residual systems separately. If rank is sufficient, it back-substitutes payloads, reconstructs the original byte length, and returns a candidate buffer. The experiment then verifies the candidate against the original SHA-256.

The limits are fixed in the decoder:

| Limit | Value |
|---|---:|
| Maximum input size | 10 MiB |
| Maximum symbol size | 4096 bytes |
| Maximum residual source variables | 256 |
| Maximum residual equations | 512 |
| Maximum coefficient entries | 32,768 |
| Maximum row-XOR operations | 16,384 |
| Estimated additional elimination workspace | 4 MiB |
| Maximum persisted unresolved indices | 128 |

The workspace estimate is not the total worker memory limit. Unresolved count can exceed the number of persisted unresolved indices because the diagnostic index list is capped. An early residual-variable exit happens before elimination; rank and equation metrics not reached at that stage must be presented as unavailable, not as evidence of rank deficiency.

**Internal evidence note.** [`server/src/research/fountain.js`](server/src/research/fountain.js), [`server/src/research/correction.js`](server/src/research/correction.js), and [`server/test/fountain.test.js`](server/test/fountain.test.js) / [`server/test/correction.test.js`](server/test/correction.test.js).

## 6.11 CAAR calibration and paired variants

The current CAAR selector computes an overhead from the configured minimum, dropout probability, safety factor, and maximum:

\[
R_{\mathrm{current}} =
\operatorname{clamp}\left(R_{\min}+\alpha\frac{p}{1-p},
R_{\min},R_{\max}\right).
\]

The `CURRENT` calibration mode invokes this existing selector and is the backend default. `DECODER_AWARE` is a separate, explicit mode; it calculates the source-symbol count, encoded count, and expected received count for the CURRENT and fixed-overhead candidates. Expected received symbols are \(E(1-p)\), under the independent-dropout assumption, and the candidate check requires that expected count to be at least \(K\).

For source counts above 256, the selector can choose fixed overhead when the current formula selected less redundancy and the fixed candidate passes the expected-received-count check. If neither candidate passes, the selector reports `NO_FEASIBLE_CONFIGURATION`. The fixed value is a fallback rather than a minimum. This implementation does not compute actual graph decodability, rank, or recovery probability and must not be described as a full decoder workload predictor.

After selection, `runCaarComparison` executes the adaptive and fixed branches separately with the same base seeds. Their symbol counts, dropout results, diagnostics, hashes, and recovery outcomes are stored separately. Calibration mode is included in normalized evaluation configuration and trial details for explicit API submissions. The current dashboard does not send this option, so its evaluations use `CURRENT`.

**Internal evidence note.** Selector: [`server/src/research/caar.js`](server/src/research/caar.js). Branch execution: [`server/src/research/correction.js`](server/src/research/correction.js). Evaluation validation and propagation: [`server/src/research/statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js). Mode-specific evaluation IDs and measured outcomes: [`pilot-results/phase5-controlled-caar-pilot-report.md`](pilot-results/phase5-controlled-caar-pilot-report.md).

## 6.12 Statistical evaluation engine and trial metrics

The evaluation normalizer validates selected experiment IDs, methods, channels, percentages, trial count, master seed, algorithm options, and constraint settings. It allows one to ten experiment IDs, at least two methods, two to 200 trials per condition, and up to 16 unique rates; it rejects a workload above 1,000 planned trial rows. Unsupported method/channel combinations are retained with status `UNSUPPORTED`, `CHANNEL_UNSUPPORTED`, and an explanatory message. The zero-rate condition is treated as supported because it requests no channel corruption.

The trial planner constructs one row per dataset, channel condition, trial index, and method. It derives deterministic seeds using SHA-256 keys. The channel-seed key contains the master seed, dataset hash, condition key, and trial index; the algorithm-seed key also contains the method. Mode is not part of the key, which enabled the Phase 5 CURRENT/DECODER_AWARE pairing. Distinct pseudo-random streams and method-specific encodings preserve reproducibility without guaranteeing identical realized corruption.

During execution, each supported trial records:

- Decoder completion, exact reconstruction, and hash-verified recovery as distinct results.
- Requested and realized channel rates and counts.
- Encoded nucleotide and payload counts.
- GC and homopolymer compliance summaries.
- Encode, simulation, decode, and full-trial recovery timings.
- Process-wide heap/RSS deltas.
- Method-specific diagnostic JSON, including Fountain decoder or separate adaptive/fixed CAAR diagnostics.

CAAR stores separate adaptive/fixed success flags, recovered hashes, decoder completion, decoder diagnostics, realized channel metrics, and storage/redundancy measures. The evaluator does not silently treat an unavailable diagnostic as a measured zero.

### 6.12.1 Statistical summaries

The summary module calculates binary recovery/decode rates and Wilson score 95% intervals. Continuous measures receive metric-specific sample counts, means, sample standard deviations, medians, minima, maxima, and Student-t 95% intervals when at least two values are available. For paired adaptive/fixed CAAR binary outcomes, it reports both-success, adaptive-only, fixed-only, both-failed, and the point difference; it marks the paired binary confidence interval as not estimated.

### 6.12.2 Storage metrics and naming

The evaluator implements three separate quantities:

\[
\text{DNA bit-equivalent overhead (\%)}
=\frac{(N_{\mathrm{nt}}\times 2/8)-B}{B}\times 100,
\]

\[
\text{nucleotide expansion factor}
=\frac{N_{\mathrm{nt}}}{B},
\qquad
\text{coding redundancy overhead (\%)}
=\frac{B_{\mathrm{coded}}-B}{B}\times 100.
\]

The two-bits-per-nucleotide term is a representation assumption, not a measured molecular-storage cost. The single-run algorithm result also has a `storageOverhead` field calculated using encoded nucleotide count versus original bytes; this has a different formula and should not be substituted for the statistical evaluator's named storage metrics.

**Internal evidence note.** Request validation, trial generation, metrics, and algorithm dispatch are in [`server/src/research/statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js). Aggregation and interval logic are in [`server/src/research/evaluationStatistics.js`](server/src/research/evaluationStatistics.js).

## 6.13 Worker processing and persistence

The standalone worker polls for pending algorithm runs and evaluation trials. Trial claiming uses a conditional update that changes a pending row to running, increments its attempt count, and timestamps the claim. Before execution, the worker reads the original file from local storage and checks it against the uploaded-file SHA-256. The trial runner then dispatches to BASELINE, Reed–Solomon, Fountain, or CAAR.

Trial results are committed transactionally. A row is updated only if its status remains `RUNNING` and its attempt count still matches the worker's claim, which prevents a stale attempt from overwriting a newer attempt. Evaluation counters are updated, and once no pending/running rows remain the worker summarizes the stored trials and marks the evaluation complete. Stale running trials are requeued or failed at the configured maximum attempt count; the documented defaults are a ten-minute stale timeout and three attempts.

A `NO_FEASIBLE_CONFIGURATION` CAAR decision is captured as a failed trial with its specific reason code and calibration details, distinct from an ordinary decoder failure or a worker exception. By contrast, ordinary Fountain resource-limit and rank-deficiency results are algorithm outcomes recorded within the trial's diagnostics.

**Internal evidence note.** Claim, retry, hash check, transaction, and progress handling are in [`server/src/research/algorithmRunner.js`](server/src/research/algorithmRunner.js); worker process lifecycle is in [`server/src/workers/researchWorker.js`](server/src/workers/researchWorker.js); persistence fields are in [`EvaluationTrial`](server/prisma/schema.prisma).

## 6.14 Results, summaries, and exports

Evaluation details are available through authenticated owner-scoped API routes. JSON exports can return either trial rows or summary scope. CSV exports similarly provide raw trials or aggregate summaries. Raw CSV includes evaluation and dataset identifiers, dataset hash, trial index, method, condition, master/channel/algorithm seeds, attempt count, normalized configuration, status/reason, source and recovered hashes, channel metrics, CAAR adaptive/fixed fields, decoder diagnostics, `metricsJson`, `detailsJson`, and timestamps.

The research dashboard exposes raw-trial CSV, aggregate CSV, and trials-plus-summary JSON download actions. The Phase 5 report states that all 12 evaluations were retrieved in JSON and CSV, each export had 120 trial rows, aggregate groups reconciled with raw rows, and CAAR pair seeds matched. This export validation is documented evidence; it was not rerun during drafting of this chapter.

**Internal evidence note.** Serialization and CSV fields are in [`server/src/research/router.js`](server/src/research/router.js); client export actions are in [`client/src/pages/ResearchPage.jsx`](client/src/pages/ResearchPage.jsx); saved reconciliation is in the [`Phase 5 report`](pilot-results/phase5-controlled-caar-pilot-report.md).

## 6.15 Testing and validation evidence

The repository includes focused test files for DNA conversion, channel simulation, Reed–Solomon, Fountain/hybrid correction, CAAR, statistical evaluation, summary statistics, API ownership and exports, and worker recovery. The Phase 5 closeout reports that the complete isolated server suite passed **79 tests, 0 failed, 0 skipped**, and focused CAAR/statistical tests passed **19/19**. It also reports a successful frontend build, Prisma validation and migration status (nine migrations, database up to date), frontend Oxlint completion with two existing warnings, and a successful Git whitespace check. No server ESLint script/dependency was available.

The suite now runs against a disposable PostgreSQL schema. This isolated schema addresses the earlier race in which the independent worker could claim the API test's pending evaluation rows. It is a test-isolation technique in the same PostgreSQL database, not a separate database service. These verification results are from the saved closeout and are not claims that tests were rerun for this chapter draft.

The available client guide still says 73 tests passed, while the later closeout records 79. This documentation discrepancy should be corrected or date-qualified by the project maintainers; this chapter uses the later closeout as the latest recorded verification.

**Internal evidence note.** Test files are in [`server/test/`](server/test/), test isolation is implemented in [`server/test/run-isolated-tests.js`](server/test/run-isolated-tests.js), and recorded check results are in [`phase5-closeout-report.md`](phase5-closeout-report.md).

## 6.16 Implementation limitations and unresolved evidence

The implementation is a software simulation and evaluation system rather than a physical DNA-storage platform. The baseline nucleotide mapping is a direct two-bit lookup; it does not by itself enforce biological constraints. The constraint analyzer reports or rejects sequence properties but does not produce a constrained alternative encoding.

The evaluation support map is narrower than the simulator: Reed–Solomon statistical trials use substitutions, Fountain/CAAR trials use dropout, and insertions/deletions are not corrected by these algorithms. Reed–Solomon's direct known-erasure mode should be described separately from the statistical-evaluation design.

The hybrid decoder has explicit computational limits. The estimated 4 MiB elimination workspace does not bound total process memory. Rank is not known for pre-elimination resource exits. DECODER_AWARE remains opt-in and uses a coarse expected-count feasibility test. Phase 5 is exploratory, with two fixture formats per nominal size and ten trials per cell; it does not establish CAAR superiority or guaranteed recovery.

The saved reports do not provide a complete historical execution-environment manifest for every study. **[EVIDENCE REQUIRED]** Add verified Node.js, database, OS, CPU/RAM, and worker concurrency details if available. **[SUPERVISOR CONFIRMATION REQUIRED]** Approve the final description of the project's engineering and experimental contributions, particularly whether the CAAR selector is framed as an implemented prototype rather than a novel algorithm.

## 6.17 Documentation and implementation consistency

Two documentation issues require explicit treatment:

1. [`client/README.md`](client/README.md) lists 73 passing tests; [`phase5-closeout-report.md`](phase5-closeout-report.md) later records 79 passing tests. This is a stale verification count, not a change to the tested behavior.
2. The README's generic single-run `storageOverhead` description compares nucleotide count with original bytes. The statistical-evaluation implementation separately computes DNA bit-equivalent overhead, nucleotide expansion, and coded-payload redundancy. These are different formulas and units; thesis tables should identify the exact metric field and formula rather than use “storage overhead” without qualification.

Two apparent differences are contextual rather than contradictory:

- The direct Reed–Solomon API supports known erasures, whereas the statistical-evaluation method/channel map includes only substitutions for Reed–Solomon.
- The backend supports explicit `DECODER_AWARE`, whereas the current research-dashboard payload omits the mode and therefore uses the `CURRENT` default.

No source, database, migration, or experiment-record changes were made to prepare these chapter drafts.
