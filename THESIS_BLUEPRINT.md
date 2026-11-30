# Thesis Blueprint

## Project

**DNA-Store: An Adaptive and Error-Resilient DNA-Based Digital Data Storage Framework**

This is a writing blueprint, not the thesis itself. It is grounded in the checked-in implementation and saved reports. The system is a software simulation and evaluation platform: it maps data to nucleotide strings and simulates selected channel errors; it does not synthesize, sequence, or physically store DNA.

## Evidence conventions

Use three labels consistently in the thesis:

- **Implementation fact** — supported by current source code, tests, and schema.
- **Measured observation** — produced by a named experiment, configuration, fixture, and export.
- **Recommendation / hypothesis** — proposed future work, not an observed result.

The root `README.md` is absent. The available product overview is [`client/README.md`](client/README.md); its test count (73) is stale relative to the Phase 5 closeout (79 passed). The report and export corpus under [`pilot-results/`](pilot-results/) is stronger evidence for experimental claims than the README.

## Thesis-wide research framing

### Suggested research questions (confirm with supervisor)

1. How do the implemented baseline, Reed–Solomon, and LT-like Fountain pipelines behave under their supported simulated channel conditions and tested data sizes?
2. What decoder workload limits are observed for the bounded hybrid Fountain decoder?
3. In the Phase 5 conditions, how did the opt-in DECODER_AWARE CAAR choice compare with CURRENT under paired seeds?
4. What do these software results establish, and what remains untested about physical DNA storage?

Do not treat these as final hypotheses without supervisor approval and a literature review. Phase 5 is exploratory, and cannot substantiate general superiority.

## Chapter 1 — Introduction

### Sections and subsections

1.1 Long-term digital preservation problem and motivation
1.2 DNA as an information representation: potential and practical barriers
1.3 Scope: a software research platform, not a laboratory storage system
1.4 Project aim and high-level objectives
1.5 Research questions (supervisor-approved wording)
1.6 Contributions and boundaries
1.7 Thesis organization

### Content and evidence

Introduce the data-storage problem using external literature, then situate DNA-Store as an educational/research application with a simulated encoding/channel/decoding pipeline. Source evidence: [`client/README.md`](client/README.md), [`server/src/research/dna.js`](server/src/research/dna.js), [`server/src/research/simulation.js`](server/src/research/simulation.js), and the experiment summaries in [`RESEARCH_RESULTS_INVENTORY.md`](RESEARCH_RESULTS_INVENTORY.md).

State contributions conservatively: integrated software implementation; reproducible evaluation workflow; bounded hybrid decoder diagnostics; and exploratory paired evaluation of an opt-in CAAR candidate policy.

### Required figures, tables, equations

- Figure 1.1: problem context and project scope boundary (software simulation versus physical synthesis/sequencing).
- Table 1.1: objectives mapped to implementation/evidence and explicit non-goals.
- Avoid quantitative claims here unless tied to one saved experiment and denominator.

### References and missing information

Academic references are needed for DNA-storage motivation, scale/cost/retention claims, and the difference between computational encoding and laboratory workflows. No verified bibliography was found in the inspected project evidence. Confirm the final research questions, institutional FYP format, and contribution wording with the supervisor.

## Chapter 2 — Problem Statement and Research Objectives

### Sections and subsections

2.1 Problem definition
2.2 Research gap as established by literature, not assumed from the implementation
2.3 Aim and measurable objectives
2.4 Research questions and (if appropriate) null/alternative hypotheses
2.5 Scope, assumptions, and exclusions
2.6 Success criteria and evaluation units

### Content and evidence

Distinguish three problems: (a) representing files as software nucleotide strings, (b) recovering files under synthetic errors, and (c) selecting CAAR redundancy within a bounded decoder. The bounded-decoder case is evidenced by [`server/src/research/fountain.js`](server/src/research/fountain.js), [`server/src/research/caar.js`](server/src/research/caar.js), and the Phase 3/4 reports.

Define a trial as an observation under a specified dataset, method, requested channel condition, seed, and configuration. Define a completed decode, exact file reconstruction, and SHA-256 verified recovery separately.

### Required figures, tables, equations

- Table 2.1: objective, measurable outcome, source evidence, and limitation.
- Table 2.2: scope matrix—simulated versus physical functionality.
- Define the estimand before testing. For Phase 5, use the per-condition paired binary difference in adaptive CAAR recovery; do not reinterpret unrelated trials as pairs.

### References and missing information

Research-gap claims need a systematic, documented literature search. The project artifacts do not contain a validated literature review, approved hypotheses, or a power calculation. If inferential claims are desired, pre-register the outcome, exclusions, pair structure, and analysis before collecting additional observations.

## Chapter 3 — Literature Review

### Sections and subsections

3.1 DNA data-storage architecture and coding pipeline
3.2 Nucleotide mapping and constrained DNA sequence design
3.3 Channel error models in DNA storage
3.4 Reed–Solomon codes and erasure/error decoding
3.5 Fountain/LT codes, robust-soliton degree distributions, and peeling
3.6 Sparse linear elimination and decoder complexity/resource bounds
3.7 Redundancy adaptation and decoder-aware code design
3.8 Evaluation methodology, reproducibility, and paired experiments
3.9 Synthesis: established findings, competing approaches, and the specific project gap

### Content and evidence

Use the implementation to identify topics, not as proof of novelty. Relevant code includes [`server/src/research/reedSolomon.js`](server/src/research/reedSolomon.js), [`server/src/research/fountain.js`](server/src/research/fountain.js), [`server/src/research/constraints.js`](server/src/research/constraints.js), and [`server/src/research/caar.js`](server/src/research/caar.js). Explain that the project implements an LT-like XOR code with robust-soliton degree selection and a bounded peeling-plus-elimination decoder; do not imply it is a production DNA-storage code.

### Required figures, tables, equations

- Table 3.1: literature comparison by code, error assumptions, decoder, and limitations.
- Table 3.2: prior adaptive redundancy / decoder-aware work, including objective, method, and evidence.
- Figure 3.1: conceptual mapping of literature approaches to this project.
- Cite the original/authoritative works for coding theory, DNA storage, sequence constraints, and statistical methods. Do not copy equations or claim novelty without checking the original sources.

### References and missing information

No academic references are supplied by this audit. All bibliographic entries, publication details, and novelty claims remain to be verified using scholarly databases and primary papers. The contribution status is preliminary until this chapter is completed.

## Chapter 4 — Background and Theoretical Foundations

### Sections and subsections

4.1 Bytes, bits, nucleotide alphabet, and 2-bit mapping
4.2 Redundancy, code rate, and coding overhead
4.3 Reed–Solomon over GF(256)
4.4 Fountain symbols, degree selection, peeling, and rank
4.5 Binary erasure/dropout channel model
4.6 Sequence composition constraints: GC and homopolymers
4.7 Hash-based integrity verification
4.8 Descriptive statistics, confidence intervals, and paired binary outcomes

### Content and evidence

Use code and clearly label assumptions: [`dna.js`](server/src/research/dna.js), [`reedSolomon.js`](server/src/research/reedSolomon.js), [`fountain.js`](server/src/research/fountain.js), [`simulation.js`](server/src/research/simulation.js), [`constraints.js`](server/src/research/constraints.js), [`integrity.js`](server/src/research/integrity.js), and [`evaluationStatistics.js`](server/src/research/evaluationStatistics.js).

Keep the following quantities separate:

```text
K = ceil(original bytes / symbol size)
E = ceil(K * (1 + R))
expected received symbols = E * (1 - p)
```

These are symbol/workload quantities, not a recovery probability. The CAAR feasibility check is a structural expected-count heuristic; actual decoder outcomes remain measured separately.

For statistical evaluations, the implementation computes Wilson score intervals for binary outcomes and Student-t intervals for continuous means. The paired binary success difference is summarized without a confidence interval; ordinary Student-t intervals are not used for paired binary recovery differences.

### Required figures, tables, equations

- Figure 4.1: byte-to-base mapping and inverse.
- Figure 4.2: source symbols → encoded symbols → dropout → peeling → bounded elimination → SHA-256 check.
- Equations for GF(256) coding, the dropout model, storage quantities below, and Wilson interval; cite a source for each theoretical result.
- Table 4.1: symbol, nucleotide, and byte units used in the project.

### References and missing information

Derive theory from verified textbooks/primary literature. Confirm the exact code convention and explain the code as implemented. The simulator models independent seeded events; it does not model correlated biological error, synthesis bias, PCR, sequencing quality, or laboratory uncertainty.

## Chapter 5 — Proposed Methodology and System Architecture

### Sections and subsections

5.1 Research design and software experiment boundary
5.2 Functional architecture: React client, Express API, PostgreSQL/Prisma, worker, private local file storage
5.3 Upload, encoding, constraints, channel, decoding, and integrity workflow
5.4 Algorithm selection and supported method/channel matrix
5.5 Dataset fixtures and immutable identity via SHA-256
5.6 Deterministic trial generation and paired seed derivation
5.7 CAAR CURRENT and DECODER_AWARE policies
5.8 Evaluation outcomes, denominators, and exclusions
5.9 Statistical analysis and reproducibility procedure
5.10 Ethical, security, and operational considerations

### Content and evidence

Use [`server/src/research/statisticalEvaluation.js`](server/src/research/statisticalEvaluation.js), [`server/src/research/router.js`](server/src/research/router.js), [`server/src/research/algorithmRunner.js`](server/src/research/algorithmRunner.js), [`server/src/workers/researchWorker.js`](server/src/workers/researchWorker.js), [`server/prisma/schema.prisma`](server/prisma/schema.prisma), and [`phase5-closeout-report.md`](phase5-closeout-report.md).

The evaluation engine pairs dataset, condition, and trial index with a deterministic shared channel seed; method-specific algorithm seeds are separately derived. The Phase 5 mode is not included in the seed key. Equal seeds and requested probabilities do **not** make the realized symbol losses identical when encoded symbol counts differ. State this as the actual pairing design.

The tested method/channel support map is: Reed–Solomon supports substitution; Fountain and CAAR support whole-symbol dropout; BASELINE simulates all implemented channel types without error correction. Unsupported method/channel combinations are retained as `UNSUPPORTED` trial rows. The direct Reed–Solomon run API also supports known erasures, but the statistical-evaluation support map does not include that mode.

CURRENT uses the unchanged CAAR selector. DECODER_AWARE compares the CURRENT candidate with fixed overhead, estimates `K`, `E`, and expected received symbols, requires expected received count at least `K`, and for `K > 256` may choose fixed overhead when CURRENT is lower and the fixed candidate passes that check. It can return `NO_FEASIBLE_CONFIGURATION`. This is not a decoder simulation or a measured probability model.

### Required figures, tables, equations

- Figure 5.1: deployment/context diagram (browser, API, database, worker, private storage).
- Figure 5.2: sequence diagram for evaluation submission, worker claim, trial execution, persistence, and export.
- Figure 5.3: CAAR decision flow, including default CURRENT, fixed fallback, and no-feasible branch.
- Table 5.1: method/channel support matrix.
- Table 5.2: Phase 5 six-fixture manifest with exact bytes and SHA-256 from [`pilot-results/phase5-controlled-caar-pilot-report.md`](pilot-results/phase5-controlled-caar-pilot-report.md).
- Table 5.3: measured metrics and exact denominators.

### References and missing information

External references are needed for coding algorithms, simulation methodology, and experimental design. Add exact software/runtime/OS/CPU/RAM/database versions from contemporaneous records if available; current pilot report does not constitute a complete hardware/software environment manifest. The historical port-4000 source provenance is explicitly unproven in the closeout report.

## Chapter 6 — Implementation

### Sections and subsections

6.1 Repository and service organization
6.2 Binary and nucleotide conversion
6.3 Upload validation, storage, and ownership checks
6.4 Biological constraint analysis
6.5 Baseline simulation and decoding
6.6 Reed–Solomon implementation and correction path
6.7 LT-like Fountain encoding and hybrid decoder
6.8 CAAR selector and calibration modes
6.9 Statistical trial planner, worker, persistence, and exports
6.10 Frontend research dashboard
6.11 Test strategy and known limitations

### Content and evidence

Describe source code, not aspirational README-only behavior. Main evidence: [`server/src/research/`](server/src/research/), [`server/test/`](server/test/), [`client/src/pages/ResearchPage.jsx`](client/src/pages/ResearchPage.jsx), [`server/prisma/schema.prisma`](server/prisma/schema.prisma), and migration files under [`server/prisma/migrations/`](server/prisma/migrations/).

The hybrid decoder processes peeling first and bounded sparse elimination second. Rank is recorded only when calculated. Rank deficiency is not a successful recovery; all successful algorithm outputs must pass exact reconstruction/SHA-256 verification.

### Required figures, tables, equations

- Figure 6.1: component/module architecture.
- Figure 6.2: decoder state/status flow and resource-limit exit points.
- Table 6.1: resource caps and scope (including the distinction between estimated elimination workspace and total process memory).
- Table 6.2: test files mapped to behaviors.
- Pseudocode for CURRENT and DECODER_AWARE decision flow, clearly marked as implementation pseudocode.

### References and missing information

Add implementation screenshots only if they are reproducible and do not expose credentials or user data. The available UI does not expose a DECODER_AWARE evaluation-mode selector; the backend API can accept/persist the mode. Do not claim a dashboard feature that is not present.

## Chapter 7 — Experimental Design and Evaluation

### Sections and subsections

7.1 Smoke and pipeline validation
7.2 Substitution evaluation (Track A)
7.3 Dropout evaluation (Track B)
7.4 Hybrid-decoder follow-up
7.5 Phase 5 paired CURRENT versus DECODER_AWARE pilot
7.6 Dataset identities and fixture limitations
7.7 Seeds, channel generation, and pairing
7.8 Outcomes, failure classes, and decoder diagnostics
7.9 Storage, runtime, and memory measurements
7.10 Export reconciliation and integrity checks
7.11 Statistical methods and exploratory status

### Content and evidence

Use the detailed chronology in [`RESEARCH_RESULTS_INVENTORY.md`](RESEARCH_RESULTS_INVENTORY.md), the 1,440-row Phase 5 report and its exports, the Phase 3 post-hybrid report, and the closeout report. State separately each experiment's configuration; do not aggregate smoke, legacy, early, corrected, hybrid, and Phase 5 trials into one sample.

Phase 5 used 6 fixtures × 2 modes × 3 methods × 4 dropout rates × 10 trials = 1,440 rows, with master seed `20261130`; symbol size 64 bytes; Fountain/fixed overhead 1.5; CAAR bounds 0.1–5 and safety factor 1.5; GC 40–60%; maximum homopolymer 3. Each evaluation had 120 rows. The 12 evaluation IDs and hashes are listed in the inventory.

### Required figures, tables, equations

- Figure 7.1: data-processing and trial-pairing pipeline.
- Table 7.1: all experiment IDs, configuration, sample counts, status, and disposition.
- Table 7.2: Phase 5 dataset manifest and hashes.
- Define recovery as exact bytes plus matching SHA-256; retain decoder completion as a separate outcome.
- Use separate formulas for DNA bit-equivalent overhead, nucleotide expansion, and coding redundancy.
- Include a flow/ledger for planned, completed, failed, and unsupported rows.

### References and missing information

The saved reports provide configuration and exports but not a full hardware/software environment record for all experiments. The data contain only two fixture formats per nominal size; they do not represent broad file populations. Ten Phase 5 trials per cell make the comparison exploratory.

## Chapter 8 — Results and Analysis

### Sections and subsections

8.1 Data integrity and trial completion
8.2 Baseline and Reed–Solomon substitution outcomes
8.3 Baseline, Fountain, and CAAR dropout outcomes
8.4 Hybrid decoder outcomes and resource limits
8.5 Phase 5 paired CAAR outcomes by dataset and dropout rate
8.6 Recovery versus decode completion
8.7 Runtime and resource measurements
8.8 Storage/redundancy trade-offs
8.9 Reconciliation and sensitivity checks

### Content and evidence

The strongest Phase 5 observed difference is limited to the two 100 KiB fixtures at 0–20% dropout: CURRENT adaptive CAAR had 0/10 recoveries in each dataset-rate cell while DECODER_AWARE chose fixed R=1.5 and had 10/10; the CURRENT decoder stopped at the 256 residual-variable limit. At 50%, both modes selected R=1.6 and paired outcomes matched (TXT 8/10; CSV 10/10). At 1 KiB and 10 KiB the modes selected the same overhead and paired outcomes matched. These are sample counts, not population-level guarantees.

### Required figures, tables, equations

- Table 8.1: full Phase 5 paired CAAR table by fixture/dropout.
- Figure 8.1: paired outcomes (both success, CURRENT-only, DECODER_AWARE-only, both fail).
- Figure 8.2: selected redundancy and decoder workload by file size/dropout.
- Table 8.2: resource-limit and rank-deficiency counts with unavailable rank explicitly marked.
- Table 8.3: decode-time medians/maxima and evaluation wall-time caveats.
- No conventional Student-t confidence interval for paired binary differences.

### References and missing information

Use trial-level exports for final plots and independently verify every plotted denominator. In Phase 5, TXT-100K CURRENT wall runtime includes a worker/API interruption and recovery interval; it is not representative compute time. Per-trial process-wide heap/RSS deltas are not peak or trial-local memory. Fixed-branch CAAR decode time was not separately exported.

## Chapter 9 — Discussion and Limitations

### Sections and subsections

9.1 Interpretation by research question
9.2 Engineering versus experimental contribution
9.3 Why the 100 KiB CURRENT failures occurred
9.4 CAAR selection and fallback limitations
9.5 Statistical and dataset limitations
9.6 Simulation-to-laboratory validity boundary
9.7 Security, ownership, and operational limits
9.8 Threats to validity and reproducibility

### Content and evidence

The evidence supports a specific statement: the selected Phase 5 decoder-aware fallback avoided a measured residual-variable cap in the tested 100 KiB low-dropout cells. It does not show general CAAR superiority. At 50%, neither mode switched to the fixed fallback because CURRENT selected 1.6; fixed-run outcomes were sometimes worse than adaptive. The DECODER_AWARE feasibility check uses expected received count and a coarse large-K fallback, not measured graph rank or a full predicted decoder workload.

### Required figures, tables, equations

- Table 9.1: validity threats, evidence, and likely direction of impact.
- Figure 9.1: boundary from simulated nucleotides to an absent physical synthesis/sequencing workflow.
- Table 9.2: supported claim / unsupported stronger claim / evidence needed.

### References and missing information

External expert/literature review remains necessary before a novelty claim. A more representative dataset suite, pre-specified larger paired study, stronger paired-binary analysis, and experimental DNA workflows are future work—not evidence from this project.

## Chapter 10 — Conclusion and Future Work

### Sections and subsections

10.1 Answers to approved research questions
10.2 Summary of implemented engineering contribution
10.3 Bounded conclusions from the saved evaluations
10.4 Prioritized future work
10.5 Closing statement

### Content and evidence

Conclude only from results already documented in the named reports. State explicitly that physical DNA synthesis, storage, and sequencing are outside scope. Recommend first completing literature verification and a carefully designed follow-up, not interpreting 10-trial results as proof.

### Required figures, tables, equations

- Table 10.1: each research question, answer supported by evidence, confidence/limitation.
- A short prioritized roadmap: source-cited literature review; benchmark/design fixes; better datasets and power planning; decoder/CAAR evaluation; physical workflow only if resources and approvals permit.

### References and missing information

Final conclusions depend on finalized research questions and the completed literature review. Do not claim universal improvement, practical deployment, or novel algorithmic status absent evidence.

## Suggested thesis-writing order

Write Chapters 5–7 first from verified artifacts, then Chapter 6, Chapter 8, and Chapter 9. Complete the literature review before finalizing novelty claims. Write the Introduction and Conclusion last, after supervisor-approved research questions and the evidence tables are stable.
