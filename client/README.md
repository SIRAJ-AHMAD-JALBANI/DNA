# DNA as Data Storage

This guide describes the existing educational/CMS product and the research application, including implemented milestones, algorithm assumptions, run instructions, verification, and known limitations.

## Product and architecture

DNA as Data Storage combines public educational content with an authenticated research workspace.

- **Frontend:** React 19 and Vite.
- **API:** Node.js and Express 5.
- **Database:** PostgreSQL through Prisma.
- **Authentication:** JWT in an HTTP-only cookie. Research APIs require authentication; public education content remains accessible without login.
- **File storage:** private local storage, behind a storage helper. Uploaded and recovered files are not served from the public asset directory.
- **Research execution:** authenticated API requests create database-backed algorithm-run records; a separate Node.js worker claims and executes pending jobs.
- **Upload limit:** 10 MiB. Supported types are TXT, PDF, PNG, JPG, CSV, and ZIP with extension, declared MIME, and signature/content checks. Text validation is heuristic, not a guarantee of document safety.
- **DNA mapping:** each byte is represented by four bases, mapping bit pairs `00=A`, `01=C`, `10=G`, `11=T`.

The existing CMS includes educational articles and videos, comments, newsletter subscriptions, scholar applications, and administrative content management. Research additions are intended to preserve those routes and screens. PostgreSQL-backed jobs are used instead of Redis/BullMQ; Python/FastAPI is not used.

## Research workflow

1. An authenticated user uploads a supported file to create an owned experiment.
2. The baseline pipeline stores encoded sequence chunks and exact metadata in PostgreSQL.
3. Decoding validates chunk count, indices, offsets, nucleotide lengths, total length, bit length, and padding before reconstructing bytes.
4. Recovered bytes are SHA-256 verified, saved to private local storage, and downloadable only by the experiment owner.
5. GC content and homopolymer runs are analyzed per chunk. `REPORT` persists/displays violations; `REJECT` blocks recovery when configured constraints fail.
6. Users may enqueue a Reed–Solomon, LT-like fountain, or CAAR algorithm run. The separate worker reads the private original, validates its hash, executes the selected experiment, persists results and metrics, and stores a verified recovery.

### Error simulation assumptions

- Baseline simulator substitution, insertion, and deletion events are independent probabilities per nucleotide; dropout is sampled once per strand/chunk.
- Deletion is applied before substitution of remaining bases; insertion is applied after each remaining base.
- Fixed seeds make the same ordered input and configuration reproducible.
- This is a simplified software channel model—not a physical synthesis/sequencing model. It does not represent correlated errors or laboratory variation.

### Algorithms and interpretation

- **Reed–Solomon:** GF(256), primitive polynomial `0x11d`, codeword length at most 255 byte symbols. Each byte is mapped to four nucleotides, and substitution events are applied per base before reassembly into byte symbols. It corrects unknown symbol errors up to half the parity length, or known erasures up to the parity length. Mixed errors and erasures are not supported. Insertions/deletions and synchronization loss are not corrected.
- **LT-like fountain:** XOR source symbols with robust-soliton degree selection. Decoding first uses peeling, then applies bounded sparse GF(2) elimination to a stalled residual system. Elimination includes each row's XOR payload; a full coefficient rank alone is not treated as recovery. Successful output is SHA-256 verified. Outcomes distinguish peeling/elimination recovery, established rank deficiency, inconsistent equations, unresolved state, and resource limits. A `RANK_DEFICIENT` result is reported only after elimination completes; `RESOURCE_LIMIT_EXCEEDED` does not imply a rank result. The fallback is capped at 256 residual variables, 512 residual equations, 32,768 coefficient entries, 16,384 row XORs, and an estimated 4 MiB of additional elimination workspace (including at most 2 MiB of residual equation payloads, excluding input/peeling state and the returned file buffer). The work is synchronously bounded by deterministic operation and symbol-size limits; there is no hard wall-clock timeout. A 10 MiB input can represent up to 10,485,760 source symbols at the minimum 1-byte symbol size, so large residuals may return a resource limit rather than invoke elimination. The channel tests whole encoded-symbol dropout only; nucleotide substitutions, insertions, and deletions are not corrected.
- **CAAR:** proposed experimental adaptive-redundancy strategy. It estimates configured channel reliability and selects bounded overhead using `minimum + safetyFactor × q/(1−q)`, clamped to configured minimum/maximum. This rule does not account for source-symbol count or whether the generated equation graph is decodable; at zero estimated dropout it selects the configured minimum. It is run against a fixed-overhead baseline with the same configured channel and seed. This is a proposal, not an experimentally established improvement.
- **Sequence previews:** show representative encoded DNA strands before/after the modeled channel and, for Reed–Solomon, the corrected codeword. These are illustrative samples, not a sequencing trace.

### Metrics

- Encoded-symbol size counts encoded bytes; encoded DNA length is four nucleotides per encoded byte.
- Storage-overhead ratio is `(encoded nucleotide count − original file byte count) / original file byte count` (zero for an empty input). It includes the four-bases-per-byte mapping and algorithm redundancy.
- Runtime values measure encoding, channel simulation, and decoding separately.
- Dashboard recovery rates are observed frequencies from the user's saved runs. A single trial is an observation, not an estimate of general recovery probability. CAAR comparisons are single-trial observations under the configured seed and channel.
- Bit and nucleotide error rates are defined by the channel simulator and must be interpreted with the corresponding channel assumptions.

## Statistical evaluation framework

The authenticated research workspace also creates additive, persisted statistical evaluations:

- Select 1–10 owned datasets, 2 or more methods, channel types, 1–16 unique error rates, and 2–200 trials per condition.
- Default trials per condition: 30. Server validation allows at most 1,000 planned trial rows and revalidates this before persistence.
- Dataset, condition, and trial index are paired across selected methods. A master-seed-derived channel seed is shared for the pair; each method receives a separate deterministic algorithm seed and an independent PRNG instance.
- Identical seeds do not imply identical realized corruption when method-specific encoded sequence lengths differ.
- Unsupported method/channel combinations remain as `UNSUPPORTED` trial rows. Runtime failures remain `FAILED`. Unsupported rows do not enter the attempted-trial denominator.
- Worker attempts time out after 10 minutes by default and retry up to 3 total attempts. Operators can configure `EVALUATION_TRIAL_STALE_TIMEOUT_MS` and `EVALUATION_TRIAL_MAX_ATTEMPTS` as positive integers. Expired attempts are atomically requeued or marked failed at the limit; only the current attempt may persist a result.
- Binary success metrics use Wilson 95% confidence intervals. Continuous metrics use mean, sample standard deviation, median, minimum, maximum, and Student-t 95% mean intervals where at least two observations exist.
- Every metric records a metric-specific sample count. Null is retained for unavailable metrics; failed trials are not silently removed from planned or supported denominators.

### Statistical storage formulas

For an original file of `originalByteCount` bytes, a protected representation of `nucleotideCount` nucleotides, and `codedPayloadByteCount` payload bytes:

```text
DNA bit-equivalent storage overhead =
((nucleotideCount * 2 / 8) - originalByteCount) / originalByteCount * 100

nucleotide expansion factor = nucleotideCount / originalByteCount
coding redundancy overhead =
(codedPayloadByteCount - originalByteCount) / originalByteCount * 100
```

For a 0-byte original file, all original-byte-denominator storage metrics are `null`. DNA mapping uses 2 bits per nucleotide and 4 nucleotides per original/mapped byte. Coding redundancy is reported separately from DNA mapping overhead. The 2-bit nucleotide-equivalent overhead is a representation assumption, not a measurement of physical DNA synthesis, sequencing, or molecular storage cost.

The dashboard also reports the adaptive/fixed CAAR paired difference. CAAR remains a proposed method; no experimental result in this milestone establishes superiority.

Memory metrics are process-wide heap-used and RSS deltas sampled before/after a trial. They are not trial-local allocation or peak-memory measurements; garbage collection and concurrent worker activity can affect the observed values.

## Milestones

| Milestone | Status | Delivered / outstanding |
|---|---|---|
| 1. Repository assessment | Complete | Audited the product, stack, APIs, schema, security, and gaps. |
| 2. Architecture design | Complete | Retained React/Express/PostgreSQL/Prisma; approved private local storage and a separate worker; deferred Python and Redis/BullMQ. |
| 3. Baseline DNA pipeline and remediation | Complete | Upload validation, binary/DNA conversion, persisted chunks, strict decoder validation, SHA-256 verification, private owner-authorized recovery, shared JWT verification, cleanup tests, and upload-signature tests. |
| 4. Biological constraints | Complete | GC and homopolymer analysis, persisted reports, `REPORT`/`REJECT` policies, API/UI integration, and tests. |
| 5. Error simulation | Complete | Seeded substitution/insertion/deletion/dropout simulation, persisted runs/corrupted chunks, owner checks, comparisons, and tests. |
| 6. Research worker and job execution | Implemented and integration-tested | Database-backed run queue and separate Node.js worker; automated integration test starts a separate worker process and observes a queued run complete. Stale-job recovery and production resource controls remain. |
| 7. Reed–Solomon | Implemented and tested | GF(256) encoder/decoder and bounded correction; no mixed unknown-error/erasure or indel correction. |
| 8. LT-like fountain coding | Implemented and tested | Robust-soliton XOR symbols; peeling-first bounded hybrid decoder with payload-aware GF(2) elimination and SHA-256 verification; dropout channel only. |
| 9. CAAR prototype | Implemented and tested | Proposed adaptive redundancy formula and fixed-baseline comparison; no superiority claim. |
| 10. Statistical evaluation framework | Implemented and integration-tested | Reusable deterministic engine, additive evaluation/trial persistence, paired seeds, worker processing, owner-checked APIs/CSV/JSON exports, Wilson/t intervals, workload limits, and dashboard summaries. Scientific claims require external controlled evidence. |
| 11. Evaluation hardening and documentation | In progress | Statistical-trial stale recovery, bounded retries, reproducibility exports, and memory-metric semantics are implemented. General algorithm-run stale recovery and production resource controls remain. |
| 12. Storage evolution and operations | Pending | Evaluate object storage, retention/cleanup, shared rate-limit storage, production deployment, and resource limits. |

## Security and operational limitations

- Uploads use in-memory multipart buffering; a 10 MiB file can create substantial process memory pressure. A previous 10 MiB measurement showed approximately 577 MiB heap growth and 704 MiB RSS growth. The worker moves algorithm CPU work out of API requests but does not eliminate upload memory pressure.
- Statistical evaluation trials abandoned in `RUNNING` are recovered after `EVALUATION_TRIAL_STALE_TIMEOUT_MS` (default `600000`) and retried up to `EVALUATION_TRIAL_MAX_ATTEMPTS` (default `3`). Both settings must be positive integers. An atomic attempt counter fences stale workers from persisting late results. General algorithm-run stale recovery, queue backpressure, and per-job CPU/memory/time limits still need hardening.
- Rate limiting currently uses in-memory counters; multi-instance deployments need a shared store and proxy configuration review.
- Local private storage is suitable for development, but not a multi-host deployment without shared storage and an operational backup/retention policy.
- GC/homopolymer checks analyze current sequences; they do not redesign or re-encode sequences to satisfy constraints.
- Reed–Solomon and fountain experiments use deliberately limited channel models. Neither currently corrects insertion/deletion synchronization loss.
- CAAR is a proposed research contribution. The current dashboard does not run statistically meaningful multi-trial experiments; do not describe it as superior without further controlled evaluation.

## Development and verification

Run commands from the repository root:

```bash
# Start the frontend, API, and research worker
npm run dev

# Run the server suite
npm test

# Or run the server suite directly
npm --prefix server test

# Build the frontend
npm --prefix client run build

# Lint the frontend
npm --prefix client run lint

# Start API and worker separately in production
npm start
npm run start:worker
```

The server loads configuration from `server/.env`. Configure `DATABASE_URL` and `JWT_SECRET` at minimum; the server requires `JWT_SECRET` at startup. Configure `CLIENT_URL` if the frontend is not on its default local URL. Do not commit secrets.

Prisma schema and additive migrations live under [`../server/prisma`](../server/prisma). Apply pending migrations only against the intended database with:

```bash
cd server
npx prisma migrate deploy
```

## Latest verification

- Server suite: **73 tests passed**, including hybrid decoder limits, saved CAAR seeds, prior Fountain failure seeds, and 1/10/100 KiB dropout cases.
- Frontend production build: **passed**.
- Frontend lint: **passed with two remaining React effect warnings** in `VideoManager.jsx` and `CommunityManager.jsx`; `ResearchPage.jsx` has no such warning.
- Prisma schema validation: **passed**; all 9 migrations were applied and the database reported up to date.
- `git diff --check`: **passed**.
