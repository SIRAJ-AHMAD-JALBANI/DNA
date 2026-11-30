# Phase 5 — Final Reliability Closeout

## Summary

- Fixed the server-test race by running the suite in a disposable PostgreSQL schema. The production evaluation queue and assertion were not changed.
- Verified the canonical API startup on port 4000. `CURRENT` and `DECODER_AWARE` both survived live request normalization, and API integration tests verify persistence for both.
- The historical cause of the earlier port-4000/4001 discrepancy is **not fully provable**: the port-4000 process had exited before its source path, revision, or startup environment was captured.
- Clean verification passed: server tests 79/79, focused CAAR/statistical tests 19/19, frontend build, Prisma validation/status, frontend Oxlint, and `git diff --check`.
- The public research database remained at 35 evaluations and 10,540 trials, with zero nonterminal evaluations. The 12 Phase 5 evaluations remain completed at 120/120 rows each.
- No research worker or API process was left running. No new evaluation, trial, dataset, migration, or historical export was created or modified.

## 1. Test race: root cause and fix

The failing test was `owner can estimate, run, inspect and export a paired statistical evaluation` in `server/test/api.test.js` (line 551). It creates 16 planned rows, of which 14 are processable and 2 are unsupported, then synchronously calls `processNextEvaluationTrial(prisma)` and asserts `processedCount === 14` (line 646). The assertion remains unchanged.

The test and the independently running research worker used the same database and the same global pending-trial queue. `claimNextEvaluationTrial` selects the oldest eligible pending row across evaluations; either worker could claim a row from the test evaluation. When the external worker claimed one first, the test's own loop processed fewer than 14, despite the worker correctly completing work. The previous failure's exact observed count was not retained.

`server/test/run-isolated-tests.js` now:

1. Creates a uniquely named `dna_test_*` schema in PostgreSQL.
2. Pushes the Prisma schema and runs the complete test suite with `DATABASE_URL` scoped to that schema.
3. Drops the temporary schema in `finally`.

The API test also refuses to run unless its connection uses this test-schema prefix. Test-spawned workers inherit the isolated URL; the production worker's public schema cannot see or claim test rows. This is a separate schema in the same PostgreSQL database, not a separately provisioned database. No production queue or evaluation behavior was changed.

Verification: `npm --prefix server test` completed with **79 passed, 0 failed, 0 skipped**. This includes the unchanged strict count assertion.
The test runner printed error logs for several intentionally invalid HTTP requests; the corresponding negative-path tests passed and the logs were not new suite failures.

## 2. Port discrepancy and canonical startup

### Historical discrepancy

The earlier observation was that an authenticated request to `/api/research/evaluations/estimate` on port 4000 returned a response without `caarCalibrationMode`, while the checked-out source run on port 4001 preserved the requested mode. The port-4000 process was observed with the command `node src/index.js`; the port-4001 instance was started from the checked-out `server` source with `PORT=4001 node src/index.js`.

The port-4000 process exited before its PID details, working directory, loaded source revision, startup environment, or logs were captured. Therefore, a stale or duplicate API instance is consistent with the evidence but is **not established as the exact root cause**. The historical process provenance and why its loaded route omitted the mode remain unproven; no source-version or environment claim is inferred.

### Canonical procedure and current verification

From the repository root, use:

```sh
npm --prefix server start
```

This runs the package's `node src/index.js` start script, loads `server/.env`, and uses port 4000 in the verified configuration. The separately managed worker is not needed to serve the API; start it only when intentionally processing jobs.

The canonical command was run and reported `Server running on http://localhost:4000`. `GET /api/health` returned `{"status":"ok","message":"Server is running","db":"connected"}`. Read-only estimate requests to the live port-4000 process returned the requested normalized modes:

| Requested mode | Returned mode | Planned rows |
|---|---|---:|
| CURRENT | CURRENT | 4 |
| DECODER_AWARE | DECODER_AWARE | 4 |

These were estimate requests only; they created no evaluations. The isolated API integration test separately verifies that both modes are persisted in evaluation configuration and trial configuration. The existing DECODER_AWARE path remains covered, and explicit CURRENT request normalization/persistence coverage was added.

## 3. Verification results

| Check | Command | Result |
|---|---|---|
| Complete server suite, isolated schema | `npm --prefix server test` | **79 passed, 0 failed, 0 skipped** |
| Focused CAAR/statistical tests | `cd server && node --test test/caar.test.js test/statisticalEvaluation.test.js` | **19 passed, 0 failed** |
| Frontend production build | `npm run build` | Passed; Vite built successfully |
| Prisma schema validation | `cd server && npx prisma validate --schema prisma/schema.prisma` | Passed |
| Prisma migration status | `cd server && npx prisma migrate status --schema prisma/schema.prisma` | 9 migrations found; database schema up to date |
| Available frontend lint | `npm --prefix client run lint` | Exit 0; two warnings described below |
| Whitespace/diff check | `git diff --check` | Passed |

The live API check used:

```sh
npm --prefix server start
curl --fail --silent --show-error http://127.0.0.1:4000/api/health
```

An inline Node probe loaded the existing Phase 5 dataset's owner, signed a local JWT, and POSTed read-only estimates for both modes to `http://127.0.0.1:4000/api/research/evaluations/estimate`. It asserted the returned mode and printed 4 planned rows for each. The server was then stopped.

Oxlint reported two existing `react(set-state-in-effect)` warnings in `client/src/components/VideoManager.jsx` and `client/src/components/CommunityManager.jsx`; neither file was changed for this closeout.

There is no server lint script or declared ESLint dependency in `server/package.json`; therefore no server ESLint check was available. `npm run lint` from the repository root also failed because the root package has no `lint` script. A diagnostic `npx eslint --version` resolved ESLint 10.16.0 into the npm cache; it was not a lint run and did not add a repository dependency or modify a manifest.

Two preliminary commands were invoked from the repository root with paths that require the `server` working directory. They failed before running their intended checks and were rerun successfully as listed above:

- `node --test test/caar.test.js test/statisticalEvaluation.test.js` — test files not found from the root; corrected command passed 19/19.
- `npx prisma validate --schema prisma/schema.prisma && npx prisma migrate status --schema prisma/schema.prisma` — schema path not found from the root; corrected commands passed.

## 4. Database and historical-data integrity

The closeout database snapshot was taken before testing and repeated afterward:

| Measure | Before | After |
|---|---:|---:|
| Evaluations | 35 | 35 |
| Trials | 10,540 | 10,540 |
| Nonterminal evaluations (`PENDING`/`RUNNING`) | 0 | 0 |
| Leftover `dna_test_*` schemas | — | 0 |

All 12 Phase 5 evaluation IDs from the controlled-pilot report were found after verification. Each remained `COMPLETED`, retained its expected mode and 120 planned rows, and had 120 `COMPLETED` trial rows. Totals: **12 evaluations / 1,440 completed rows**.

| Evaluation ID | Mode | Result |
|---|---|---|
| `cmx33817q0001lbm2cyfksjwm` | CURRENT | 120/120 completed |
| `cmx3381bt0003lbm2oc8ok8ki` | DECODER_AWARE | 120/120 completed |
| `cmx3381fa0005lbm2di7ta53w` | CURRENT | 120/120 completed |
| `cmx33u7p70007lbm2c244bd8i` | DECODER_AWARE | 120/120 completed |
| `cmx33u7yh0009lbm2gxajo87j` | CURRENT | 120/120 completed |
| `cmx33u88v000blbm2kfxavxd3` | DECODER_AWARE | 120/120 completed |
| `cmx33u8hf000dlbm2tnwds9tw` | CURRENT | 120/120 completed |
| `cmx33u8tg000flbm2maqgt2rd` | DECODER_AWARE | 120/120 completed |
| `cmx34eoiz000hlbm2ixs7ineq` | CURRENT | 120/120 completed |
| `cmx34eosf000jlbm2n7hvl37z` | DECODER_AWARE | 120/120 completed |
| `cmx34ep1o000llbm21zrbzpfd` | CURRENT | 120/120 completed |
| `cmx34ep9m000nlbm2a3jkmvxf` | DECODER_AWARE | 120/120 completed |

The 24 existing Phase 5 JSON/CSV export files remain present. Closeout verification made no writes to the public research tables: the API probes were estimate-only, Prisma status was read-only, and server tests used and removed their isolated schema. No research evaluation, experimental trial, dataset, or duplicate fixture was created. Historical records and export files were not edited.

The final process check used:

```sh
ps -eo pid,ppid,args | grep -E '[n]ode .*src/(index|workers/researchWorker)\.js|[n]pm .*start' || true
ss -ltnp 2>/dev/null | grep -E ':(4000|4001)\b' || true
```

It returned no API/worker process or listener. `find pilot-results/phase5-controlled-caar-pilot-exports -maxdepth 1 -type f | wc -l` returned `24`.

## 5. Final status, changed files, and limitations

At completion, no API or standalone research worker process was running, and ports 4000 and 4001 had no listener. The test-owned worker used by an existing API test is stopped by that test's cleanup.

Closeout changes:

- `server/package.json` — routes `npm test` through the isolated-schema runner.
- `server/test/run-isolated-tests.js` — creates, uses, and removes a unique test schema.
- `server/test/api.test.js` — guards against public-schema test execution and checks CURRENT mode normalization/persistence; the strict `processedCount === 14` assertion is preserved.
- `phase5-closeout-report.md` — this report.

Earlier Phase 4/5 implementation changes and pilot artifacts already present in the worktree were retained and not reverted. The closeout did not modify CAAR formulas, decoder limits, or production worker behavior.

Remaining limitations:

1. The old port-4000 process's source revision, working directory, and environment cannot be recovered, so the historical discrepancy's precise process-level cause remains unproven.
2. Test isolation uses a temporary PostgreSQL schema in the existing database rather than a separate database instance; the test schema was dropped and no leftover schema remains.
3. Server-side ESLint was unavailable; the available frontend Oxlint check passed with the two existing warnings above.
4. No prior export checksum snapshot was available for byte-for-byte before/after comparison. The closeout did not write or regenerate any pilot export, and all 24 files remain present.
