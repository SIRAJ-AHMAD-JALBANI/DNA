# Phase 4 - CAAR Calibration Investigation

## 1. Executive summary

The existing evidence is internally consistent: adaptive and fixed outcomes, hashes, dropout metrics and decoder diagnostics are persisted separately, and aggregate CAAR counts reconcile with trial rows. There is no unsupported statistical-superiority claim in the new report or exports.

The main 100 KiB limitation is not a rank claim or a demonstrated lack of equations. In the representative 0%, 5% and 20% adaptive trials, peeling leaves more unresolved source symbols than the hybrid decoder's 256-variable limit. The decoder returns `RESOURCE_LIMIT_EXCEEDED` before residual-equation construction or elimination, so rank, elimination operations and coefficient-entry counts are not available.

The 100 KiB adaptive minimum overhead is too low for the existing residual-variable budget. However, the 50% adaptive and fixed cases show that high residual-variable counts can also block fixed decoding. This means CAAR should not solve the problem only by selecting more equations; it must estimate whether the resulting residual system is feasible for the current decoder.

Recommendation: do not change the formula yet. Next, implement an opt-in decoder-aware candidate in a separate variant, preserve the current selector and fixed fallback, add pre-decode workload diagnostics, and run a 1,440-row paired pilot across the existing six datasets.

## 2. Existing evidence audit

### 2.1 Export and implementation trace

Inspected:

- [Phase 3 report](/home/siraj/Documents/DNA/pilot-results/phase3-hybrid-track-b-20261130/final-report.md)
- [Phase 3 export directory](/home/siraj/Documents/DNA/pilot-results/phase3-hybrid-track-b-20261130)
- All six `full.json`, `raw-trials.csv`, `aggregate.json` and `aggregate.csv` exports
- [caar.js](/home/siraj/Documents/DNA/server/src/research/caar.js)
- [fountain.js](/home/siraj/Documents/DNA/server/src/research/fountain.js)
- [correction.js](/home/siraj/Documents/DNA/server/src/research/correction.js)
- [statisticalEvaluation.js](/home/siraj/Documents/DNA/server/src/research/statisticalEvaluation.js)
- [evaluationStatistics.js](/home/siraj/Documents/DNA/server/src/research/evaluationStatistics.js)

### 2.2 Evidence reconciliation

Each Phase 3 evaluation has 360 planned, 360 completed and 360 full-JSON/raw-CSV trial rows. There are no failed, unsupported or nonterminal trial rows. Original and recovered hashes match for every exact reconstruction; no mismatch or exact-reconstruction/hash inconsistency was found.

CAAR persistence is separate:

- `caarAdaptiveRecoverySuccess`
- `caarAdaptiveRecoveredSha256`
- `caarAdaptiveDecodeCompletion`
- `caarFixedRecoverySuccess`
- `caarFixedRecoveredSha256`
- `caarFixedDecodeCompletion`
- adaptive and fixed decoder diagnostics

The adaptive/fixed fields are populated independently in `statisticalEvaluation.js`; no fixed hash is copied from the adaptive variant. Aggregate paired counts use these fields. CAAR's point difference is `(adaptive-only - fixed-only) / paired-trial-count`, and paired binary intervals remain unavailable rather than being represented by invalid Student-t intervals.

No unsupported statistical-superiority statement was found. The report describes exploratory behavior and explicitly recommends further calibration research.

### 2.3 Discrepancies

No trial-versus-aggregate outcome discrepancy was found. The following reporting limitations are present:

- Process-wide heap and RSS deltas can be negative and reflect worker scheduling, garbage collection and concurrency; they are not decoder peak-memory measurements.
- Resource-limit diagnostics do not include `coefficientEntryCount` or a `firstExceededLimit` field.
- Low-dropout resource-limit trials return `residualEquationCount: null`, `eliminationOperationCount: 0`, and `eliminationMemoryBytes: 0` because elimination never begins.
- `decoderRank` is correctly null for resource-limit cases; the implementation does not claim rank deficiency until elimination completes.
- The report is consistent with the raw exports, but it does not list exact resource-limit representative seeds or the first exceeded limit. That should be added to future diagnostics.

## 3. 100 KiB resource-limit root cause

For a 102486-byte TXT or 102491-byte CSV input at 64-byte symbols:

```text
K = ceil(102486 / 64) = 1602
```

Both CSV/TXT representative 100 KiB trials used 1602 source symbols.

The relevant 100 KiB adaptive overheads were:

| Requested dropout | Selected overhead | Encoded symbols |
|---:|---:|---:|
| 0% | 0.1000 | 1763 |
| 5% | 0.1789 | 1889 |
| 20% | 0.4750 | 2363 |
| 50% | 1.6000 | 4166 |

Representative raw-trial observations:

| Dataset | Rate | Variant | Encoded | Received | Residual variables | Result |
|---|---:|---|---:|---:|---:|---|
| TXT | 0% | Adaptive | 1763 | 1763 | 1479 | Resource limit |
| TXT | 5% | Adaptive | 1889 | 1798 | 1085 | Resource limit |
| TXT | 20% | Adaptive | 2363 | 1882 | 993 | Resource limit |
| TXT | 50% | Adaptive | 4166 | 2054 | 678 | Resource limit |
| CSV | 0% | Adaptive | 1763 | 1763 | 1265 | Resource limit |
| CSV | 5% | Adaptive | 1889 | 1800 | 1373 | Resource limit |
| CSV | 20% | Adaptive | 2363 | 1920 | 1135 | Resource limit |
| CSV | 50% | Adaptive | 4166 | 2105 | Peeling recovered | Success |
| TXT | 50% | Fixed | 4005 | 1978 | 1094 | Resource limit |
| CSV | 50% | Fixed | 4005 | 2028 | Peeling recovered | Success |

The termination is in `decodeLT` immediately after peeling:

1. Peeling stalls.
2. `unresolved.unresolvedSymbolCount` is compared with `MAX_RESIDUAL_SOURCE_VARIABLES = 256`.
3. For the cases above, unresolved variables exceed 256.
4. The decoder returns `RESOURCE_LIMIT_EXCEEDED`.
5. Residual equations, elimination operations and rank are not calculated.

Therefore the exact root cause of low-dropout 100 KiB failures is the combination of low adaptive redundancy and the residual-variable safety cap. It is not evidence that the coefficients or source payloads are invalid. It is not possible to classify 100 KiB low-dropout systems as rank-deficient or full-rank from existing diagnostics because elimination is blocked before rank is established.

At 50%:

- TXT adaptive had 28 peeling successes and 2 resource-limit trials.
- CSV adaptive had 30 peeling successes.
- Fixed TXT had 17 peeling successes and 13 resource-limit trials.
- Fixed CSV had 18 peeling successes and 12 resource-limit trials.

These 50% fixed failures show that peeling redundancy alone does not guarantee that residual variables fit the elimination budget.

The resource-limit diagnostics are sufficient to prove the limit was hit, but insufficient to distinguish which post-peeling elimination limit would have been exceeded in the same trial. The first unresolved-variable limit currently prevents that distinction.

## 4. Current CAAR selector limitations

The current formula is:

```text
R(p) = clamp(minimumOverhead + safetyFactor * p / (1 - p),
             minimumOverhead, maximumOverhead)
```

For the current settings:

| Dropout p | Selected R |
|---:|---:|
| 0% | 0.1000 |
| 5% | 0.1789 |
| 20% | 0.4750 |
| 50% | 1.6000 |

Limitations:

- It does not receive source symbol count `K`.
- It does not estimate encoded or received equation count.
- It does not consider the 256-variable residual budget.
- It does not consider peeling probability or rank-deficiency risk.
- It does not distinguish a low-reliability channel from a payload too large for residual elimination.
- It is additive in `p/(1-p)` but gives no decoder or target-success evidence.
- Its 0.1 minimum is the dominant cause of low-adaptive redundancy at low dropout.
- Fixed overhead is available but is not used as a decoder-aware fallback.

Measured behavior at 1 KiB and 10 KiB is evidence that one-size-fits-all selected overhead is inappropriate but does not prove the selector formula is universally wrong. It establishes the need for a K-aware, workload-aware candidate.

## 5. Proposed decoder-aware calibration design

### 5.1 Design principles

The proposed selector must remain bounded and preserve the existing API:

1. Compute source symbol count `K = ceil(B / symbolSize)`.
2. Compute a candidate from the current formula for compatibility.
3. Estimate encoded equation count:

```text
E(R) = ceil(K * (1 + R))
```

4. Estimate expected received count under independent binomial symbol loss:

```text
N_received = E(R) * (1 - p)
```

5. Apply evidence or calibration factors only after they are measured.
6. Estimate decoder feasibility conservatively:

```text
N_expected_residual <= min(256, available residual-variable budget)
```

7. Candidate overhead must not make the typical residual workload exceed the decoder budget.
8. Fixed overhead 1.5 should remain a fallback candidate, but only if its estimated feasibility and recovery evidence justify it.
9. If no candidate fits, report `NO_FEASIBLE_CONFIGURATION` rather than silently changing historical behavior.

### 5.2 Practical bounded candidate

A bounded stage 1 strategy, without claiming theoretical recovery probability, is:

```text
R_min_workload = maximum(
    R_current,
    R_fixed as a feasibility candidate,
    decoder calibration fit based on measured K and p
)
R_selected = clamp(R_min_workload, configured minimum, configured maximum)
```

A more implementation-oriented form is to define a measured calibration table:

```text
R_candidate(K, p) =
  R_current(K, p)
  + gain_K * (100 KiB residual-risk indicator)
  + gain_p * measured recovery deficit
```

There is not enough evidence for a probability formula or gain coefficients. The table must first be populated from paired pilot observations.

For an initial implementation, an empirical lower-bound strategy is safer:

- Keep `R_current`.
- Calculate a decoded feasibility estimate from K and expected residual size.
- Try increasing overhead in small bounded steps.
- Stop before exceeding 256 residual variables in the intended workload.
- Fall back to fixed 1.5 if fixed meets the feasibility threshold.
- Retain an explicit `feasibleFallback`/`noFeasibleFallback` field.

This is decoder-aware without treating fixed overhead as proof of superiority.

### 5.3 Mathematical assumptions

Measured:

- `K`
- Actual encoded symbol count
- Actual received symbol count
- Peeling/recovered/unresolved symbol counts
- Residual variable/equation counts
- Decoder terminal status
- Exact SHA-256 result
- Encoding, decoding and recovery time

Assumed only for planning:

- Symbol loss is approximated as independent with probability `p`.
- Peeling and elimination residual size can be empirically represented as a function of `K`, `p` and redundancy.
- Increasing redundancy tends to reduce unresolved variables and rank-deficiency risk; Phase 3 observations support this weakly but do not establish a universal monotonic guarantee.

Not yet justified:

- Any exact recovery probability model
- Any probability that a full-rank residual system exists
- Any random-degree peeling success bound
- Any general mapping from residual variables to 100 KiB runtime or memory

### 5.4 Fixed fallback

Fixed 1.5 is the known fallback, not a proof of universal correctness:

- It recovered 30/30 in 100 KiB 0%, 5% and 20%.
- It had resource-limit or lower exact recovery in other conditions.
- It is frequently competitive or better in 1 KiB and 10 KiB.
- Its feasibility must still be checked against expected residual variables.

The proposed selector should compare candidates using measured decoder capacity, not only lower overhead.

## 6. Expected behavior

### 1 KiB

K is about 17-18 symbols. Existing fixed 1.5 has a strong advantage at low dropout. A proposed selector may need a lower bound above 1.5 for low dropout, but a fixed minimum may reduce adaptive benefit. It should be calibrated to residual-variable and rank-deficiency outcomes rather than simply defaulting to fixed.

### 10 KiB

K is about 161-162 symbols. Adaptive and fixed are close, so the proposed selector should preserve current adaptive overhead unless measured recovery or workload evidence justifies a change.

### 100 KiB

K is 1602 symbols. Current low-dropout overheads generate 1763-2363 symbols, but after peeling the residual system exceeds 256 variables. Proposed selection should increase redundancy or select fixed fallback only after a workload-feasibility estimate. At 50%, adaptive 1.6 was better in 100 KiB Phase 3 trials, so the selector must preserve that behavior rather than always choosing fixed.

## 7. Bounded validation pilot

Do not start this pilot in the current phase.

### 7.1 Existing datasets

Reuse and verify:

| Dataset | ID | Size | SHA-256 |
|---|---|---:|---|
| TXT-1K | `cmx1xzz8s0001pu209wowwmrj` | 1070 | `9a6993fbea0bd826b701eaf4e84e03b98e74624ed6945a8584e35c9da0ec7f49` |
| CSV-1K | `cmx1xzz9y0003pu202u4bzx9n` | 1079 | `aa721f0261a44c227c0d2b91c9b0502e653b501bb5704e4a4cc32ffab0945ddb` |
| TXT-10K | `cmx1xzzao0005pu20lcss9mkl` | 10290 | `090425fa4090165ead48e8b554d6c39d839892775c4a200cccf3ba074f2be57a` |
| CSV-10K | `cmx1xzzbd0007pu20o9933nfk` | 10298 | `69e9681cf826fb6ce9b9c32039f8a7b6852a20b6f70c26bab687ee3b04832b4c` |
| TXT-100K | `cmx1xzzcd0009pu20kfyo4xmz` | 102486 | `c8a0065957825ddd6b549ffd01558e6d57bcf0b7be95a195fe9b864ce4c18d1d` |
| CSV-100K | `cmx1xzzdd000bpu2080pmyebi` | 102491 | `e6f6a07f3497b97f9630c13e3a3296b08c7e29d7b3fe71d0db0de48b6b4098ad` |

No duplicate upload.

### 7.2 Pilot configurations

Two bounded CAAR modes are required for the next implementation:

1. `current`: existing selector formula.
2. `decoder-aware`: proposed candidate and explicit fixed fallback.

For each of the six datasets and each mode:

- Methods: `BASELINE`, `FOUNTAIN`, `CAAR`
- Channel: `DROPOUT`
- Rates: 0%, 5%, 20%, 50%
- Trials: 10
- Master seed: `20261130`
- Symbol size: 64
- Fountain/fixed overhead: 1.5
- Minimum: 0.1
- Maximum: 5
- Safety factor: 1.5
- Constraints: GC 40–60%, maximum homopolymer 3

This creates:

```text
rows per evaluation =
1 dataset × 3 methods × 4 rates × 10 trials
= 120 planned rows
```

One evaluation per dataset per mode:

```text
12 evaluations
6 datasets × 2 modes
120 rows per evaluation
1440 total planned rows
```

This is below the existing 1000-row limit for every individual evaluation. The 12 evaluations submit 1440 trials in total.

Fixed CAAR and current adaptive seeds are paired within each trial. The proposed mode should use the same master seed and trial indices so fixed and channel seeds remain comparable. Adaptive algorithm seeds remain method-specific and deterministic.

Before implementation, confirm whether the proposed mode can be represented without changing the public API validator. If it cannot, do not bypass the restriction; stop and report the blocker.

### 7.3 Measurements

For each trial persist or export:

- Exact recovery and SHA-256
- Requested and realized dropout
- Source, encoded and received symbol counts
- Redundancy
- Peeling completion
- Residual variables and equations
- Rank only when elimination establishes it
- Coefficient-entry count
- Elimination operation count
- Workspace estimate
- First exceeded resource limit
- Decoder status
- Encoding, simulation, decoding and recovery time

No underpowered pilot result should be called superior. The pilot is for feasibility, seed replay and calibration-fit evidence only.

## 8. Risks and limitations

- A target probability model may be overfit with 10 trials per condition.
- A selector fit can be dominated by the degree-distribution seed sample.
- Fixed overhead can itself resource-limit at large size and 50% dropout.
- Raising adaptive redundancy can improve recovery but worsen decoding workload.
- A 256-residual-variable rule cannot distinguish rank deficiency from solvable systems while it remains an early return.
- Process-wide memory and runtime measurements are noisy.
- Adaptive/fixed channel seeds are paired, but exact fixed reconstruction between modes must use the same seed and configuration.
- The existing export and Prisma structures may need additive diagnostics; no migration is needed if JSON diagnostics are sufficient.

## 9. Exact implementation steps for the next approved phase

1. Add opt-in configuration for `CAAR_CALIBRATION_MODE` or an equivalent backward-compatible field. Do not alter the existing default formula.
2. Keep `selectAdaptiveRedundancy` behavior unchanged for the current mode.
3. Add a pure candidate-evaluation helper that returns:
   - selected overhead
   - candidate source and encoded symbol counts
   - expected received count
   - estimated residual-risk state
   - fixed-fallback decision
   - feasibility status
   - model assumptions
4. Add diagnostics for the first exceeded resource limit:
   - unresolved-variable limit
   - residual-equation limit
   - coefficient-entry limit
   - operation limit
   - memory limit
5. Do not persist coefficient matrices or large index arrays.
6. Add focused tests for 1 KiB, 10 KiB and 100 KiB, zero/nonzero dropout, rank-deficient systems and each resource-limit branch.
7. Add deterministic replay tests with the Phase 3 seeds.
8. Run unit/API tests and export consistency checks.
9. Execute only the approved 1,440-row pilot.

## 10. Files inspected

- [Phase 3 report](/home/siraj/Documents/DNA/pilot-results/phase3-hybrid-track-b-20261130/final-report.md)
- [Phase 3 aggregate/final validation](/home/siraj/Documents/DNA/pilot-results/phase3-hybrid-track-b-20261130/final-validation.json)
- [Phase 3 full JSON exports](/home/siraj/Documents/DNA/pilot-results/phase3-hybrid-track-b-20261130/evaluations)
- [caar.js](/home/siraj/Documents/DNA/server/src/research/caar.js)
- [fountain.js](/home/siraj/Documents/DNA/server/src/research/fountain.js)
- [correction.js](/home/siraj/Documents/DNA/server/src/research/correction.js)
- [statisticalEvaluation.js](/home/siraj/Documents/DNA/server/src/research/statisticalEvaluation.js)
- [evaluationStatistics.js](/home/siraj/Documents/DNA/server/src/research/evaluationStatistics.js)

## 11. Files modified

Only this report was created:

- [phase4-caar-calibration-investigation.md](/home/siraj/Documents/DNA/pilot-results/phase4-caar-calibration-investigation.md)

No application code, schema, configuration, database records or historical exports were modified.

## 12. Tests and operations

- No test suite was run; this was a read-only evidence and implementation audit.
- No evaluation was created or rerun.
- No dataset was uploaded.
- No worker was started or stopped as part of this phase.
- The worker is stopped; no worker process was observed.
- The API health endpoint was reachable and reported database connectivity.
- Database row fingerprint and counts were not changed by this investigation.
