# Chapter 5 — Proposed Methodology and System Architecture

## 5.1 Research approach and scope

This project combines the implementation of a software research platform with controlled computational experiments. The platform represents file bytes as nucleotide strings, applies selected synthetic channel errors, executes decoding procedures, and records recovery and resource outcomes. The experiments evaluate these software procedures under specified inputs and deterministic random seeds.

The study does **not** synthesize DNA, store molecules, sequence samples, or measure laboratory behavior. “DNA storage” in this chapter refers to a software representation and simulated processing pipeline. Any conclusions about molecular storage, laboratory error distributions, physical density, cost, or retention are outside the evidence collected by this project.

The methodology has four objectives:

1. Implement and exercise file-to-nucleotide conversion, integrity checking, sequence analysis, and selected error-correction methods.
2. Measure exact recovery and decoder outcomes under the channel conditions supported by each method.
3. Record decoder workload and bounded-resource failures rather than treating all unsuccessful trials as equivalent.
4. Compare the opt-in `DECODER_AWARE` CAAR selection policy with the unchanged `CURRENT` policy using the saved paired Phase 5 pilot.

The final research questions and any confirmatory hypotheses require supervisor approval. **[SUPERVISOR CONFIRMATION REQUIRED]** The project evidence supports descriptive, condition-specific questions; it does not support a claim that CAAR is generally superior.

**Internal evidence note.** The system boundary and objectives are supported by [`client/README.md`](client/README.md), [`server/src/research/dna.js`](server/src/research/dna.js), [`server/src/research/correction.js`](server/src/research/correction.js), [`server/src/research/statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js), and the [`Phase 5 controlled pilot report`](pilot-results/phase5-controlled-caar-pilot-report.md).

## 5.2 System architecture

DNA-Store is organized as a browser-based research application backed by an API, database, worker, and private local file storage. The React/Vite client submits authenticated requests to an Express API. The API validates uploads and evaluation configurations, checks ownership, persists jobs and metadata through Prisma, and exposes result and export endpoints. A separate Node.js worker claims pending algorithm and statistical-evaluation work from PostgreSQL, reads the corresponding original file from private storage, verifies its hash, executes the requested computation, and persists the outcome.

Two related processing paths should be distinguished:

- **Baseline DNA experiment.** Upload creates an experiment, uploaded-file record, and encoding job. A subsequent encode action maps the file to nucleotide chunks, records mapping and length metadata, and runs biological-constraint analysis. A later decode action validates the chunks, reconstructs the bytes, and verifies the recovered file.
- **Algorithm/statistical evaluation.** A submitted run or evaluation reads the original file and applies the selected BASELINE, Reed–Solomon, Fountain, or CAAR path. Statistical evaluations persist one row per planned dataset/method/condition/trial combination, including unsupported combinations and failures.

The API persists compact metadata and JSON diagnostics; it does not store a physical DNA sample. The original and successfully recovered files are held by private local storage helpers rather than the public static asset directory.

> **Figure 5.1 placeholder — DNA-Store logical architecture.** Show the browser-based React client, authenticated Express API, PostgreSQL/Prisma database, separate Node.js worker, and private local original/recovered file stores. Use arrows to distinguish upload/API requests from worker job execution and result/export responses. Label physical synthesis and sequencing as out of scope.

**Internal evidence note.** Architecture is supported by [`server/src/index.js`](server/src/index.js), [`server/src/research/router.js`](server/src/research/router.js), [`server/src/research/algorithmRunner.js`](server/src/research/algorithmRunner.js), [`server/src/workers/researchWorker.js`](server/src/workers/researchWorker.js), [`server/prisma/schema.prisma`](server/prisma/schema.prisma), and [`client/src/pages/ResearchPage.jsx`](client/src/pages/ResearchPage.jsx).

## 5.3 File representation, encoding, and chunking

An uploaded file is read as a byte sequence. For the baseline mapping, each byte is represented by four two-bit values, each mapped to one nucleotide:

| Bit pair | Nucleotide |
|---|---|
| `00` | A |
| `01` | C |
| `10` | G |
| `11` | T |

Thus, for an original file of \(B\) bytes, the direct mapping produces \(4B\) nucleotides before any channel changes. The implementation includes a helper that can materialize a binary string from a buffer, but the normal baseline buffer encoder maps byte bit-pairs directly to nucleotides rather than requiring a separately persisted binary-string intermediate.

The baseline encoder groups the nucleotide sequence into chunks. The upload workflow initializes an encoding job with a configured chunk size of 4096 nucleotides. Each stored chunk has an index and sequence identifier, nucleotide offset and length, corresponding byte-range metadata, and constraint results. Since 4096 is divisible by four, the default baseline chunk boundary is aligned to complete byte mappings. The encoding metadata also tracks original byte length, original bit length, padding, total nucleotide length, and expected chunk count.

The generic binary-string encoder can append a zero bit when an arbitrary input bit-string has odd length. For file buffers, the bit length is a multiple of eight, so the file-to-buffer path uses zero padding. This distinction should be retained when describing the two encoder helpers.

The coded methods use their own representations before nucleotide display or constraint analysis. Reed–Solomon first creates byte-symbol codewords; Fountain first creates fixed-size source and XOR symbols. The resulting coded bytes are then represented as four nucleotides per byte for sequence analysis and preview. Consequently, a “source symbol” or “encoded symbol” in a coded experiment is not the same unit as one nucleotide.

> **Figure 5.2 placeholder — File-to-nucleotide encoding and reconstruction.** Show bytes → two-bit pairs → A/C/G/T bases → ordered chunks with offsets and lengths; then show metadata validation, inverse mapping, removal of declared padding, byte reconstruction, and final size/hash verification.

During reconstruction, chunks are ordered and checked for duplicate or missing indices, invalid bases, inconsistent offsets and lengths, incorrect total nucleotide count, invalid padding, or a mismatch with the declared original bit/byte lengths. Only after these structural checks does the decoder map bases back to bits and bytes.

**Internal evidence note.** Mapping, chunk creation, padding, and reconstruction checks are in [`server/src/research/dna.js`](server/src/research/dna.js); the direct binary helper is [`server/src/research/binary.js`](server/src/research/binary.js); persistence fields are in the `EncodingJob` and `DNAChunk` models in [`server/prisma/schema.prisma`](server/prisma/schema.prisma).

## 5.4 Biological sequence constraints

The sequence analyzer reports whether a sequence contains only A, C, G, and T; its GC percentage; its longest homopolymer run; and any run longer than the configured maximum. The default configuration uses a GC range of 40–60%, a maximum homopolymer length of 3, a maximum sequence length of 4096 nucleotides, and a `REPORT` policy.

The analyzer examines sequences already produced by the mapping or coding pipeline. It does not choose a different nucleotide mapping, modify the data representation, or re-encode a sequence to meet the constraints. In the statistical-evaluation normalizer, the policy is set to `REPORT`, so constraint findings are measurements rather than trial-rejection criteria. Other baseline workflows can accept a `REJECT` policy and reject a workflow when configured constraints fail; this is not the behavior of the statistical-evaluation trials.

Constraint compliance is a software sequence property, not evidence that a sequence can be synthesized or sequenced successfully in a laboratory.

**Internal evidence note.** Constraint defaults, validation, and issue reporting are implemented in [`server/src/research/constraints.js`](server/src/research/constraints.js). Statistical evaluation normalizes its constraint policy in [`server/src/research/statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js).

## 5.5 Simulated error channels

The simulator supports four synthetic event types:

| Channel event | Software operation | Method support in statistical evaluations |
|---|---|---|
| Substitution | A nucleotide is replaced with one of the other three bases. | BASELINE and Reed–Solomon |
| Insertion | A random nucleotide is inserted after a retained base. | BASELINE only |
| Deletion | A nucleotide is omitted. | BASELINE only |
| Dropout | A whole strand/chunk or encoded symbol is removed. | BASELINE, Fountain, and CAAR |

In the baseline nucleotide simulator, a chunk-level dropout decision is sampled before per-base changes. For retained sequences, deletion is sampled before substitution, and insertion is sampled after each retained base. The statistical evaluator uses an independently seeded channel generator for each trial. Reed–Solomon's direct experiment path instead applies nucleotide substitutions to the DNA representation of each byte-symbol codeword; it also has a separate known-erasure mode that is available to direct algorithm runs but is not listed as a supported channel in the statistical-evaluation map.

Fountain and CAAR dropout is performed at the encoded-symbol level: each encoded XOR symbol is either available to the decoder or omitted. Thus the channel opportunity unit differs between baseline dropout (a nucleotide strand/chunk) and coded dropout (an encoded symbol). A requested probability is not the same as the observed loss fraction in a finite trial.

These are seeded software models with independent pseudo-random draws. The implementation does not model correlated errors, synthesis/sequencing context, quality scores, PCR effects, or laboratory variation. It also does not implement a decoder for insertion/deletion synchronization loss.

> **Figure 5.3 placeholder — Simulated channel operations.** Draw a separate path for baseline per-nucleotide substitution/insertion/deletion and whole-chunk dropout, a Reed–Solomon byte-symbol substitution/known-erasure path, and Fountain/CAAR encoded-symbol dropout. Label method/channel combinations that are unsupported by the statistical evaluator.

**Internal evidence note.** The baseline simulator is [`server/src/research/simulation.js`](server/src/research/simulation.js); Reed–Solomon's direct symbol-channel simulator is in [`server/src/research/correction.js`](server/src/research/correction.js); statistical-evaluation method support and seeded trial generation are in [`server/src/research/statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js).

## 5.6 Coding methods and supported conditions

### 5.6.1 BASELINE

BASELINE maps the original bytes directly to nucleotide chunks, applies the selected synthetic channel, and attempts to reconstruct the original bytes without an error-correcting code. For a substitution, insertion, deletion, or dropout, decoding may fail because the sequence or chunk structure no longer matches the original metadata. BASELINE is therefore an uncorrected control, not a coding method that supports correction of all four channel types.

### 5.6.2 Reed–Solomon

The implementation encodes byte symbols over GF(256), using primitive polynomial `0x11d`, and divides longer inputs into codewords no longer than 255 byte symbols. With parity length \(r\), the conventional implementation correction budgets are at most \(\lfloor r/2 \rfloor\) unknown byte-symbol errors or at most \(r\) known erasures within a codeword. The statistical evaluation models nucleotide substitutions and then groups each four-base byte back into a GF(256) symbol for decoding. A direct run can instead supply known byte-symbol erasure positions.

The statistical-evaluation support map includes Reed–Solomon for substitution only. The direct erasure capability must not be presented as a tested statistical-evaluation condition. The implementation does not support mixed unknown errors and known erasures in one decoding mode, nor insertion/deletion correction.

### 5.6.3 LT-like Fountain

The Fountain encoder splits the input into source symbols of configured size \(S\) bytes. If the file contains \(B\) bytes, the source-symbol count is:

\[
K = \left\lceil \frac{B}{S} \right\rceil .
\]

It generates at least \(K\) encoded symbols, with configured overhead \(R\):

\[
E = \max\left(K,\left\lceil K(1+R)\right\rceil\right).
\]

Each encoded symbol is the bytewise XOR of a seeded selection of source symbols. Symbol degree is sampled from an implementation of a robust-soliton distribution (defaults \(c=0.1\), \(\delta=0.05\)). The statistical evaluation uses independent whole-symbol dropout for this method.

This should be described as the project's LT-like Fountain implementation. No literature-based performance or asymptotic guarantee is asserted in this chapter. **[EVIDENCE REQUIRED]** A literature review should establish and cite any theoretical properties discussed in the final thesis.

### 5.6.4 CAAR

CAAR runs two Fountain experiments per trial: an adaptive-overhead run and a fixed-overhead comparison. The adaptive run is chosen by a calibration mode; the fixed branch uses the configured fixed overhead. Both receive the same algorithm and channel seeds, but different overheads create different encoded symbol counts and therefore can produce different realized loss counts.

The statistical evaluation records the adaptive and fixed outcomes independently, including each branch's success, decoded hash where recovered, decoder diagnostics, and storage-related metrics. The comparison is not based on copying one branch's result to the other.

**Internal evidence note.** Reed–Solomon implementation: [`server/src/research/reedSolomon.js`](server/src/research/reedSolomon.js) and [`correction.js`](server/src/research/correction.js). Fountain encoder/decoder: [`server/src/research/fountain.js`](server/src/research/fountain.js). CAAR comparison path: [`server/src/research/correction.js`](server/src/research/correction.js).

## 5.7 Hybrid decoding and bounded resource policy

The Fountain decoder first applies peeling: it repeatedly uses degree-one equations to recover source symbols and removes the known symbols from other equations. If peeling recovers every source symbol, decoding completes on that path. If unresolved symbols remain, the decoder may construct a residual system and perform sparse GF(2) elimination. The elimination includes both coefficient rows and their byte-payload XOR operations.

The decoder distinguishes peeling recovery, elimination recovery, rank deficiency, inconsistent equations, unresolved state, and resource-limit exits. It records rank only when elimination reaches the rank calculation. Full rank alone is not considered file recovery: the decoder must solve payloads, reconstruct the original bytes, and pass the caller's exact size and SHA-256 verification.

The bounded-decoder limits are:

| Resource | Limit |
|---|---:|
| Maximum Fountain input | 10 MiB |
| Maximum symbol size | 4096 bytes |
| Residual source variables | 256 |
| Residual equations | 512 |
| Coefficient entries | 32,768 |
| Row-XOR operations | 16,384 |
| Estimated additional elimination workspace | 4 MiB |

The 4 MiB figure is an estimate scoped to elimination workspace, including residual payload/solution, estimated row objects, coefficients, and temporary coefficient-XOR capacity. It is not the worker's total memory limit or process RSS cap. When unresolved variables exceed 256 immediately after peeling, the decoder returns before constructing residual equations; rank and later equation/workspace measurements are then unavailable, not zero-measured facts and not evidence of rank deficiency.

> **Figure 5.4 placeholder — Hybrid decoder flow and resource exits.** Show input validation → peeling → success/hash check or residual-variable check → residual equation/coefficient/memory checks → bounded elimination → rank check → payload back-substitution → exact length and SHA-256 verification. Mark each early resource exit and show “rank unavailable” when elimination is not reached.

**Internal evidence note.** Limits and stages are in [`server/src/research/fountain.js`](server/src/research/fountain.js). The Phase 3 and Phase 4 evidence documents explain the observed 100 KiB residual-variable exits: [`Phase 3 report`](pilot-results/phase3-hybrid-track-b-20261130/final-report.md) and [`Phase 4 calibration investigation`](pilot-results/phase4-caar-calibration-investigation.md).

## 5.8 CAAR calibration modes

### 5.8.1 CURRENT

`CURRENT` is the default mode. It calls the existing selector, whose selected overhead is:

\[
R_{\text{current}} =
\operatorname{clamp}\left(
R_{\min} + \alpha\frac{p}{1-p},
R_{\min},
R_{\max}
\right),
\]

where \(p\) is the configured dropout probability, \(R_{\min}\) and \(R_{\max}\) are configured bounds, and \(\alpha\) is the safety factor. At \(p=1\), the implementation selects the configured maximum directly. The formula is unchanged by `DECODER_AWARE`.

### 5.8.2 DECODER_AWARE

`DECODER_AWARE` is an explicit opt-in policy. It evaluates a candidate from the CURRENT selector and the fixed-overhead candidate. For each candidate, it computes:

\[
K = \left\lceil \frac{B}{S}\right\rceil,\qquad
E(R) = \left\lceil K(1+R)\right\rceil,\qquad
\mathbb{E}[N_{\mathrm{received}}] = E(R)(1-p).
\]

The expected received count assumes independent symbol dropout. A candidate is marked structurally feasible if the expected received count is at least \(K\). When \(K>256\), if the CURRENT candidate uses less overhead than fixed and the fixed candidate passes that expected-count check, the selector may choose fixed overhead as a fallback. If both candidates fail the expected-count check, it returns `NO_FEASIBLE_CONFIGURATION`.

This policy does not sample a degree graph, predict peeling completion, calculate a residual matrix rank, or estimate a recovery probability. The 256 threshold is a coarse policy boundary informed by the decoder cap; it is not an exhaustive calculation of decoder-resource feasibility. Fixed overhead is a fallback candidate, not a minimum redundancy requirement, and adaptive overhead is not forced to be at least 1.5.

The backend normalizer defaults a missing mode to `CURRENT` and rejects unsupported values. Phase 5 requests explicitly selected both modes. The current research dashboard evaluation form does not submit a calibration-mode field, so dashboard-submitted evaluations use the backend default `CURRENT`; the API can accept and persist `DECODER_AWARE`.

**Internal evidence note.** The selector and candidate calculations are in [`server/src/research/caar.js`](server/src/research/caar.js). Request normalization and mode propagation are in [`server/src/research/statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js). Frontend payload construction is in [`client/src/pages/ResearchPage.jsx`](client/src/pages/ResearchPage.jsx). The paired mode comparison is [`Phase 5 report`](pilot-results/phase5-controlled-caar-pilot-report.md).

## 5.9 Experimental design, datasets, and pairing

### 5.9.1 Primary Phase 5 design

The primary comparison for this chapter is the saved Phase 5 controlled paired pilot. It comprised six existing file fixtures, two CAAR calibration modes, three methods, four requested dropout rates, and ten trial indices:

\[
6\ \text{datasets}\times 2\ \text{modes}\times
3\ \text{methods}\times 4\ \text{rates}\times 10\ \text{trials}
= 1{,}440\ \text{trial rows}.
\]

There were 12 evaluations, one for each dataset/mode combination, with 120 planned rows per evaluation. The methods were BASELINE, FOUNTAIN, and CAAR; dropout rates were 0%, 5%, 20%, and 50%; master seed was `20261130`; symbol size was 64 bytes; Fountain/fixed CAAR overhead was 1.5; CAAR bounds were 0.1–5 with safety factor 1.5; GC limits were 40–60%; and maximum homopolymer length was 3. All 1,440 rows completed, with zero unsupported or worker-failed rows, according to the saved report. Decoder resource-limit outcomes within a trial are algorithm outcomes, not worker failures.

The verified fixtures are:

| Dataset | Actual bytes | SHA-256 |
|---|---:|---|
| TXT-1K | 1,070 | `9a6993fbea0bd826b701eaf4e84e03b98e74624ed6945a8584e35c9da0ec7f49` |
| CSV-1K | 1,079 | `aa721f0261a44c227c0d2b91c9b0502e653b501bb5704e4a4cc32ffab0945ddb` |
| TXT-10K | 10,290 | `090425fa4090165ead48e8b554d6c39d839892775c4a200cccf3ba074f2be57a` |
| CSV-10K | 10,298 | `69e9681cf826fb6ce9b9c32039f8a7b6852a20b6f70c26bab687ee3b04832b4c` |
| TXT-100K | 102,486 | `c8a0065957825ddd6b549ffd01558e6d57bcf0b7be95a195fe9b864ce4c18d1d` |
| CSV-100K | 102,491 | `e6f6a07f3497b97f9630c13e3a3296b08c7e29d7b3fe71d0db0de48b6b4098ad` |

The mode-specific evaluation IDs were:

| Dataset | CURRENT evaluation | DECODER_AWARE evaluation |
|---|---|---|
| TXT-1K | `cmx33817q0001lbm2cyfksjwm` | `cmx3381bt0003lbm2oc8ok8ki` |
| CSV-1K | `cmx3381fa0005lbm2di7ta53w` | `cmx33u7p70007lbm2c244bd8i` |
| TXT-10K | `cmx33u7yh0009lbm2gxajo87j` | `cmx33u88v000blbm2kfxavxd3` |
| CSV-10K | `cmx33u8hf000dlbm2tnwds9tw` | `cmx33u8tg000flbm2maqgt2rd` |
| TXT-100K | `cmx34eoiz000hlbm2ixs7ineq` | `cmx34eosf000jlbm2n7hvl37z` |
| CSV-100K | `cmx34ep1o000llbm21zrbzpfd` | `cmx34ep9m000nlbm2a3jkmvxf` |

The per-evaluation cap is 1,000 planned rows; each Phase 5 evaluation planned 120, so the design remained within that cap. The 12 evaluation records are separate and were submitted through supported API validation.

### 5.9.2 Seed pairing

For each trial, the evaluation engine derives a channel seed from the master seed, dataset SHA-256, condition key, and trial index. It derives a separate algorithm seed with the method included in the key. Calibration mode is not included in either key. Therefore, corresponding CURRENT and DECODER_AWARE rows share mode-independent channel and method-specific algorithm seeds, and BASELINE/FOUNTAIN controls are reproducible across modes.

Pairing means the same seed and requested dropout probability are used; it does not mean the same realized number of dropped symbols. CAAR overhead can change encoded symbol counts, so the number and fraction of realized symbol losses may differ. The report verified matching seeds across all 720 method-level rows and 240 CAAR mode pairs. This seed pairing and the corresponding trial index form the basis of the mode comparison.

### 5.9.3 Other saved experiments

The Phase 5 comparison is not pooled with earlier work. Earlier evidence includes corrected substitution Track A (two evaluations, 1,440 rows, seed `20261129`), corrected dropout Track B (six evaluations, 2,160 rows, seed `20261129`), the post-hybrid Track B follow-up (six evaluations, 2,160 rows, seed `20261130`), a small diagnostic micro-run, and superseded or legacy-excluded evaluations. Their fixtures, trial counts, channel conditions, and research purposes differ. Their evaluation IDs and dispositions are catalogued in [`RESEARCH_RESULTS_INVENTORY.md`](RESEARCH_RESULTS_INVENTORY.md).

> **Figure 5.5 placeholder — Phase 5 experimental workflow and pairing.** Show six hash-identified datasets, four dropout conditions, ten indexed trials, identical master seed and matching derived seeds across two explicit CAAR modes, the three methods, separate CAAR adaptive/fixed branches, and JSON/CSV result reconciliation. Annotate that encoded lengths can differ, so actual loss counts need not match.

**Internal evidence note.** Full configuration, hashes, IDs, runtime notes, paired outcomes, decoder diagnostics, and export reconciliation are in [`pilot-results/phase5-controlled-caar-pilot-report.md`](pilot-results/phase5-controlled-caar-pilot-report.md). The 24 original export files are in [`pilot-results/phase5-controlled-caar-pilot-exports/`](pilot-results/phase5-controlled-caar-pilot-exports/).

## 5.10 Outcomes, integrity verification, and storage metrics

The primary recovery outcome is a boolean exact-file recovery. Recovery is counted as successful only when the decoded bytes have the original length and the recovered SHA-256 equals the original SHA-256. Decoder completion is recorded separately: a decoder may return a candidate payload that still fails hash verification, and a decoder may stop before returning a payload. Worker failure and unsupported method/channel rows are separate statuses.

For each trial, the evaluation framework records applicable requested and realized error measures, channel counts, sequence-constraint measures, timing, memory deltas, and decoder diagnostics. Fountain diagnostics can include source/encoded/received symbol counts, recovered and unresolved source symbols, peeling completion, elimination attempt, residual variables/equations, rank where calculated, coefficient entries, row-XOR operations, estimated elimination workspace, and first exceeded resource limit. Unreached values are unavailable rather than imputed.

The following quantities must remain separate:

1. **Nucleotide expansion factor**, a count ratio:

\[
\text{nucleotide expansion factor}
= \frac{N_{\mathrm{nt}}}{B},
\]

where \(N_{\mathrm{nt}}\) is the number of encoded nucleotides and \(B\) is original bytes.

2. **DNA bit-equivalent storage overhead**, a software-defined representation measure using the assumption of two bits per nucleotide:

\[
\text{DNA bit-equivalent overhead (\%)}
= \frac{(2N_{\mathrm{nt}}/8)-B}{B}\times 100.
\]

This is not physical DNA density, cost, or molecular storage overhead.

3. **Coding redundancy overhead**, based on coded payload bytes:

\[
\text{coding redundancy overhead (\%)}
= \frac{B_{\mathrm{coded}}-B}{B}\times 100,
\]

where \(B_{\mathrm{coded}}\) is the encoded payload-byte count.

For zero-byte inputs, original-byte-denominator measures are unavailable. Some single-run result fields use a different nucleotide-count-based `storageOverhead`; reports must state that field's formula rather than treating it as one of the three statistical-evaluation quantities above.

## 5.11 Statistical analysis

For single-condition binary outcomes, the evaluation summary reports successes, attempted sample count, rate, and a 95% Wilson score interval. Continuous metrics are summarized with metric-specific sample counts, mean, sample standard deviation, median, minimum, maximum, and Student-t 95% confidence interval for the mean when at least two observations are available. Missing measurements remain null rather than receiving fabricated values.

For paired CAAR adaptive-versus-fixed outcomes within an evaluation, the system reports both-success, adaptive-only, fixed-only, and both-failed counts and the point difference. It does not estimate a confidence interval for the paired binary difference. Similarly, the Phase 5 CURRENT-versus-DECODER_AWARE comparison should be presented as paired categories and per-condition differences; an ordinary Student-t interval for paired binary outcomes is inappropriate.

The Phase 5 sample size was ten trials per condition and there were two fixtures per nominal file size. The findings are exploratory. They do not establish population recovery probabilities, statistical superiority, a universal size threshold, or a guarantee that larger overhead improves recovery.

Runtime and memory measures have limits. Algorithm encode/simulation/decode times are distinct from persisted evaluation wall time. Evaluation wall time includes queue delays and, for TXT-100K CURRENT, a worker/API interruption and recovery interval. Heap/RSS are process-wide before/after deltas, not trial-local allocation or peak memory. Fixed-branch CAAR decode time was not separately exposed in the Phase 5 trial export.

**Internal evidence note.** Metric generation is in [`server/src/research/statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js); interval and summary behavior is in [`server/src/research/evaluationStatistics.js`](server/src/research/evaluationStatistics.js). Phase 5 statistical limitations are recorded in the [`pilot report`](pilot-results/phase5-controlled-caar-pilot-report.md).

## 5.12 Reproducibility and data integrity

The evaluation request is normalized and validated before estimating or creating work. It allows one to ten owned datasets, two or more selected methods, supported channel types and rates, two to 200 trials per condition, and at most 1,000 planned trial rows for one evaluation. Unsupported combinations are retained as explicit `UNSUPPORTED` rows. The worker verifies the stored original file against the uploaded-file SHA-256 before executing the trial.

For reproducibility, a thesis appendix should retain, for each study, the evaluation IDs, dataset byte counts and hashes, method/channel configuration, options, constraints, master seed, trial indices, derived seeds, exports, and completion counts. Phase 5 exports were reconciled against all 12 evaluation IDs and their raw trial rows; the saved report records that all 1,440 rows completed and all successful recovery hashes matched.

The test isolation and data-integrity checks in [`phase5-closeout-report.md`](phase5-closeout-report.md) are reliability evidence, not research trials. They reported 35 evaluations, 10,540 trials, and zero nonterminal research evaluations after closeout; the 12 Phase 5 evaluations and 1,440 rows remained unchanged.

## 5.13 Methodological limitations and pending information

The dataset suite contains two text/CSV fixtures at each nominal size. It does not characterize arbitrary file types or a population of files. The simulator is not calibrated to a laboratory process. Phase 5's ten trials per cell are insufficient for strong general conclusions, and its paired binary interval is unestimated. The DECODER_AWARE selector is a coarse heuristic that checks expected received count and applies a large-\(K\) fallback; it does not measure a decoder outcome before choosing the candidate.

The project reports do not provide a complete contemporaneous hardware/software environment manifest for all historical evaluations. **[EVIDENCE REQUIRED]** Recover environment versions, CPU/RAM, operating system, and worker/API concurrency from contemporaneous records if they exist; otherwise state that the information was not recorded. **[SUPERVISOR CONFIRMATION REQUIRED]** Confirm final research questions, whether the Phase 5 pilot is the primary empirical comparison, and the institution's required format for exploratory studies.

No academic references are supplied in this draft. **[EVIDENCE REQUIRED]** Add verified primary/authoritative citations before making theoretical claims about DNA storage, Reed–Solomon, Fountain codes, sequence constraints, or statistical methods.

