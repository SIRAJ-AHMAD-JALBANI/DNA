# Thesis Gaps and Actions

## Purpose

This is a prioritized thesis-preparation checklist based on current code and saved reports. It does not propose or run a new experiment, modify source, or alter research data.

## Priority 0 — Establish thesis scope and trustworthy source of truth

| Action | Why it matters | Evidence / completion criterion |
|---|---|---|
| Confirm thesis title, department template, word limits, required chapter order, and submission rules with the supervisor. | The requested chapter order may differ from institutional requirements. | Approved thesis brief and formatting checklist. |
| Agree final research questions and claim boundaries before writing results or novelty. | Existing results are exploratory and do not establish superiority. | Supervisor-approved questions, outcome definitions, and scope. |
| Treat [`client/README.md`](client/README.md) as the current product guide; note root `README.md` is absent. | Avoid citing a nonexistent root document. | A short evidence index can point to source modules, saved reports, exports, and closeout. |
| Correct or qualify stale documentation test count (73 in client README vs. 79 in closeout) when documentation maintenance is authorized. | Prevent contradictory verification statements. | README references an exact dated verification or removes the outdated count. This audit did not edit it. |

## Priority 1 — Build a citation-ready evidence base

### 1. Verify and preserve experimental provenance

- Make a thesis evidence table from [`RESEARCH_RESULTS_INVENTORY.md`](RESEARCH_RESULTS_INVENTORY.md), retaining evaluation IDs, fixture sizes/hashes, seed, methods, channels, options, row counts, status, report path, and export path.
- For any result used in a figure, trace it to raw JSON/CSV trial rows and state the actual denominator; do not rely solely on summarized prose.
- Separate corrected, initial/superseded, legacy-excluded, diagnostic, post-hybrid, and Phase 5 records. Do not pool incompatible conditions.
- Preserve the Phase 5 report's pairing caveat: seeds and requested dropout are paired; realized drop counts need not match because encoded lengths differ.
- Describe the 100K Phase 5 findings as two specific fixtures and 10 trials per condition, not a general law.
- If an academic reanalysis requires additional calculations, make a reproducible script and derive results from existing exports only; do not modify the source exports.

### 2. Verify definitions, units, and denominator choices

- Use separate metrics and formulas for DNA bit-equivalent storage overhead, nucleotide expansion factor, and coding redundancy. The DNA-bit measure assumes two bits per nucleotide; it is not physical density/cost.
- Separate algorithm decode completion, exact reconstruction, SHA-256 verification, `FAILED` worker row, unsupported row, rank deficiency, and resource-limit exit.
- State when rank or residual-system quantities are null because the decoder stopped before calculating them.
- Do not equate reported process-wide heap/RSS deltas with peak or trial-local memory.
- Distinguish algorithm decode time from evaluation wall time. Phase 5 TXT-100K CURRENT's long wall time included interruption/recovery.

### 3. Complete scholarly literature review and novelty check

Search and cite primary/authoritative sources for:

1. DNA data-storage architecture, encoding/decoding, synthesis/sequencing, retention, throughput, and practical constraints.
2. Reed–Solomon coding and GF(256) error/erasure correction.
3. LT/Fountain coding, robust soliton distributions, peeling, sparse elimination, and decoder complexity.
4. GC content/homopolymer constraints and constrained DNA sequence design.
5. Simulation validity and error models in DNA storage.
6. Binary confidence intervals, paired binary outcomes, exploratory studies, reproducibility, and sample-size/power planning.
7. Existing adaptive redundancy and decoder-aware calibration methods—critical before any novelty claim.

No bibliography has been verified in this audit. Do not create citations from memory or invent papers, authors, identifiers, or claims.

## Priority 2 — Produce the thesis figures and tables

| Deliverable | Required content | Evidence |
|---|---|---|
| System architecture | Browser, API, Postgres/Prisma, Node worker, private file store; trust and ownership boundaries. | [`client/README.md`](client/README.md), [`router.js`](server/src/research/router.js), [`algorithmRunner.js`](server/src/research/algorithmRunner.js), [`schema.prisma`](server/prisma/schema.prisma) |
| Data-flow sequence | Upload → hash/validate → map/encode → constraint report → channel simulation → decode → SHA-256 → persistence/export. | `server/src/research/` |
| Decoder flow | Peeling, residual construction, limits, elimination, rank-deficient/unresolved/resource-limit, payload solve, hash verification. | [`fountain.js`](server/src/research/fountain.js), [`correction.js`](server/src/research/correction.js) |
| CAAR decision flow | CURRENT default; DECODER_AWARE candidate estimates, fixed fallback, `NO_FEASIBLE_CONFIGURATION`, actual decode. | [`caar.js`](server/src/research/caar.js), Phase 5 report |
| Supported channel matrix | Baseline, RS, Fountain, CAAR versus substitution/insertion/deletion/dropout; note direct RS erasures separately from statistical evaluator. | [`statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js), [`correction.js`](server/src/research/correction.js) |
| Fixture manifest | Six corrected/Phase 5 file sizes and SHA-256 values. | Phase 5 report and corrected Track A/B reports |
| Experiment chronology | IDs, design, trials, seeds, configuration, status, and disposition for every study cited. | [`RESEARCH_RESULTS_INVENTORY.md`](RESEARCH_RESULTS_INVENTORY.md) |
| Paired Phase 5 chart | The four paired binary cells by dataset/dropout; indicate ten observations per cell and no paired CI. | Phase 5 raw exports and report |
| Resource outcome chart/table | Residual variables, cap, first exceeded limit, rank availability, recovery status. | Phase 3/Phase 5 report and JSON/CSV exports |

Diagrams should use neutral labels and indicate unavailable or simulated components. Never depict physical synthesis/sequencing as implemented.

## Priority 3 — Make methods and statistical claims defensible

- State the experimental unit and pairing key: master seed + dataset hash + condition + trial index; method is included in algorithm-seed derivation; calibration mode is not in the seed key.
- Explain the independent seeded PRNG streams and why shared seed does not force the same realized channel corruption when candidate encodings differ in length.
- Present phase-specific denominators and completion status. Unsupported rows should not be silently counted as attempted recovery observations.
- For Phase 5, report both concordant and discordant CAAR pairs, not only marginal success percentages.
- Do not use an ordinary Student-t confidence interval for paired binary differences. Existing summaries leave this interval unestimated. If inferential paired testing is later approved, select and justify an appropriate paired-binary method before analysis.
- Treat n=10 per Phase 5 cell and two fixtures per nominal size as exploratory; avoid broad claims or strong causal conclusions.
- Report the decoder-aware selector as heuristic. It compares only CURRENT and fixed candidates, uses expected received-symbol count, and does not forecast peeling/rank or ensure a feasible decoder workload.
- A future confirmatory study would need broader files, pre-specified hypotheses and outcomes, power/sample planning, fixed runtime environment, controlled worker load, and a documented treatment of resource-limit failures. This is a recommendation, not completed project evidence.

## Priority 4 — Document implementation and deployment boundaries

- Clearly state there is no physical DNA synthesis, molecular storage, sequencing, or lab validation.
- Explain that biological constraints are analyzers/reporters and do not redesign sequences.
- State the coding method limits: RS substitution and direct known erasures; Fountain/CAAR dropout; no decoder for insertions/deletions or synchronization loss.
- Report hybrid decoder caps exactly: 256 residual variables, 512 residual equations, 32,768 coefficient entries, 16,384 row-XOR operations, estimated 4 MiB elimination workspace; distinguish this workspace estimate from worker/process memory.
- Describe authentication and owner-scoped research routes without claiming a comprehensive security review. Mention local file storage, in-memory upload buffering/rate limits, and incomplete production multi-host/resource controls as documented limitations.
- State the UI/API discrepancy: the API supports explicit CURRENT/DECODER_AWARE; the current dashboard form submits no mode and defaults to CURRENT.
- For process reliability, cite [`phase5-closeout-report.md`](phase5-closeout-report.md): test race fixed via isolated schema; historical port discrepancy's precise source/process cause remains unproven.

## Unproven or prohibited claims

Do not state or imply:

- DECODER_AWARE is universally better or CAAR is superior.
- A selected overhead guarantees recovery or expresses a theoretical recovery probability.
- Rank alone means successful recovery.
- A resource-limit exit is rank deficiency.
- The observed software bit-equivalent storage overhead is physical DNA density, cost, or storage efficiency.
- The project performs DNA synthesis, actual sequencing, or molecular storage.
- The simulated error rates reproduce laboratory error distributions.
- The system is production-ready, multi-host safe, or comprehensively secure.
- Novelty has been established before literature verification.
- Different pilot configurations can be aggregated into a common sample without justification.

## Recommended writing order

1. Confirm scope and research questions with the supervisor.
2. Draft experimental methodology and dataset/provenance tables from saved reports.
3. Draft architecture and implementation using the code evidence.
4. Draft results from Phase 5 exports and the separately labeled historical pilots.
5. Complete literature review and novelty assessment; revise contribution claims.
6. Write discussion and limitations.
7. Write introduction and conclusion last.
8. Update project documentation after thesis evidence and final verification are approved.

## Remaining unknowns

- Approved institutional format and final research questions.
- Verified academic bibliography and novelty assessment.
- Complete hardware/software environment provenance for each historical experiment.
- Exact provenance of the earlier API instance on port 4000; the closeout states it could not be proven.
- Whether a future academic review wants additional statistics derived from the existing exports. No further experiment is necessary to deliver this blueprint.

