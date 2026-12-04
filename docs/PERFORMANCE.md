# Performance and Load Testing

Two mandatory k6 scenarios, both executed on 2026-11-30 against the integrated system (all five modules, authentication, RBAC and the transactional audit trail enabled). The raw k6 summaries are committed under [`performance/results/`](../performance/results/). Every figure below is copied from them.

| Scenario | Script | Workload |
|---|---|---|
| Read-heavy | [`performance/population-history.js`](../performance/population-history.js) | `GET /api/v1/population/:villageId` returning 500 records with nested sources |
| Authenticated write | [`performance/authenticated-writes.js`](../performance/authenticated-writes.js) | EDITOR flow per iteration: `POST /sources` → `POST /population` → `PUT /population/:id`, with a real JWT from `POST /auth/login` |

## Environment

| Item | Value |
|---|---|
| Host | Intel Core i7-12700H, 15.7 GB RAM, Windows 11 Pro |
| API | `node dist/server.js` (compiled TypeScript), Node.js v24.14.0, `NODE_ENV=test`, port 3999, structured request logging on |
| Database | PostgreSQL 16.16 (`postgres:16-alpine`) in Docker Desktop 29.9.3, isolated disposable database, all 24 migrations applied |
| Load generator | k6 v0.57.0 (`grafana/k6:0.57.0` container) reaching the host API through `host.docker.internal` |

API, database and load generator share one machine, so absolute numbers include contention between them. Comparisons are valid only between runs on this setup.

## Reproduce

```powershell
# 1. Disposable test database (DB_TEST_NAME must differ from DB_NAME), migrated and seeded
$env:NODE_ENV = "test"
node scripts/verify-test-database.js
npx sequelize-cli db:migrate --env test
npx sequelize-cli db:seed:all --env test

# 2. Fixtures
npx --no-install tsx scripts/population-performance.ts seed     # 50 villages x 5 sources x 100 years = 25,000 records
$env:WRITE_BENCH_PASSWORD = "<choose a 12+ character password>"
npx --no-install tsx scripts/write-performance.ts seed          # fixture village + benchmark EDITOR

# 3. API
npm run build
$env:PORT = "3999"; node dist/server.js
```

In a second terminal:

```powershell
docker run --rm -v "${PWD}/performance:/scripts:ro" grafana/k6:0.57.0 run -e BASE_URL=http://host.docker.internal:3999 -e VILLAGE_ID=089c75b1-6f4d-442a-af37-000000000001 /scripts/population-history.js
```

```powershell
docker run --rm -v "${PWD}/performance:/scripts:ro" grafana/k6:0.57.0 run -e BASE_URL=http://host.docker.internal:3999 -e VILLAGE_ID=0b5e7c00-0000-4000-8000-000000000002 -e EDITOR_EMAIL=write-benchmark-editor@example.test -e EDITOR_PASSWORD=$env:WRITE_BENCH_PASSWORD -e RUN_ID=run1 /scripts/authenticated-writes.js
```

Cleanup:

```powershell
npx --no-install tsx scripts/write-performance.ts cleanup
```

```powershell
npx --no-install tsx scripts/population-performance.ts cleanup
```

Cleanup removes every benchmark row except audit entries, because `audit_logs` is append-only by design (see [SECURITY_ACCESS_CONTROL.md](SECURITY_ACCESS_CONTROL.md)). Run benchmarks only on a disposable database.

## Workload and thresholds

Both scenarios use a k6 `constant-arrival-rate` executor: a 10-second warm-up, then a 60-second measured `steady` phase. Thresholds apply to the steady phase only.

| | Read-heavy | Authenticated write |
|---|---|---|
| **Target** arrival rate (k6 `constant-arrival-rate`) | 40 requests/s | 10 flows/s = **30 writes/s** |
| Max VUs | 80 | 80 |
| Latency threshold | p95 < 250 ms | p95 < 300 ms per write |
| Error threshold | < 1% | < 1% |
| Other thresholds | 0 dropped iterations, ≥ 2,380 requests | 0 dropped iterations, ≥ 1,790 writes |

**Why these thresholds:**

- **Reads:** the 250 ms p95 is the team's original target for an interactive page load of a full 100-year population series.
- **Writes:** 300 ms p95 per write keeps the three-step editorial flow under one second. 30 writes/s is far above a realistic editorial team, so the run measures headroom rather than typical load.
- **Correctness checks:** the read scenario checks the record count in `setup()`, and the write scenario checks every status code (201/201/200) and that the account is an EDITOR.

## Results (steady phase)

| Metric | Read-heavy (current code) | Authenticated write |
|---|---|---|
| Target in the steady window | 40 req/s × 60 s = 2,400 | 30 writes/s × 60 s = 1,800 |
| Completed in the steady window (`steady_requests`) | 2,400 | 1,800 |
| **Achieved throughput** (completed / 60 s steady window) | **40.0 req/s** (100% of target, 0 dropped) | **30.0 writes/s** (100% of target, 0 dropped) |
| Rate printed by k6 for `steady_requests` | 34.25/s | 25.65/s |
| Average latency | **21.45 ms** | **10.23 ms** |
| Median | 21.21 ms | 8.94 ms |
| p90 | 26.25 ms | 15.14 ms |
| p95 | **28.31 ms** | **15.97 ms** |
| Max | 52.81 ms | 27.56 ms |
| HTTP error rate | 0.00% (0 / 2,400) | 0.00% (0 / 1,800), checks 100% (1,890 / 1,890) |
| Dropped iterations | 0 | 0 |
| Thresholds | all passed | all passed |

Per-step write latency over the whole run, including warm-up:

| Step | Average | p95 |
|---|---|---|
| `POST /sources` | 14.05 ms | 17.59 ms |
| `POST /population` | 8.80 ms | 12.62 ms |
| `PUT /population/:id` | 9.01 ms | 12.56 ms |

## Final release re-run (same scenarios, final build)

Both scenarios were re-run during release qualification on the final code (after the Prompt 6 and 7 changes), with the same fixtures and workload. Raw output: [`2026-11-30-final-read.txt`](../performance/results/2026-11-30-final-read.txt), [`2026-11-30-final-authenticated-writes.txt`](../performance/results/2026-11-30-final-authenticated-writes.txt).

| Steady phase | Read-heavy | Authenticated write |
|---|---|---|
| Completed in steady window / target | 2,401 / 2,400 | 1,803 / 1,800; checks 100% (1,893/1,893) |
| **Achieved throughput** (completed / 60 s) | **40.0 req/s** | **30.0 writes/s** |
| Rate printed by k6 for `steady_requests` | 34.26/s | 25.71/s |
| Average | 19.29 ms | 9.39 ms |
| p90 / p95 | 23.46 ms / **24.69 ms** | 13.53 ms / **14.44 ms** |
| Max | 38.45 ms | 19.82 ms |
| Errors / dropped | 0% / 0 | 0% / 0 |
| Thresholds | all passed | all passed |

**Target vs achieved:**

- The arrival rate is the **target** load that k6 tries to inject. The achieved throughput is what the API actually completed in the 60-second steady window. A system that falls behind shows achieved < target and non-zero `dropped_iterations`, as in the team's original unoptimized run (31.73 req/s achieved against a 40 req/s target, 496 dropped).
- k6 divides each counter by the **whole run** (10 s warm-up + 60 s steady + shutdown ≈ 70 s). That is why its printed `steady_requests` rate (e.g. 34.26/s) is lower than the achieved steady throughput (2,401 / 60 s = 40.0/s).
- In every run here, achieved equals target, with 0 dropped iterations.

## Read optimization: before and after, reproduced

The team's earlier analysis ([population-performance.md](population-performance.md)) found that building Sequelize model instances for a 500-row response dominated application time. The fix was to read with `raw: true, nest: true` in `PopulationRepository.findByVillage`. To verify that finding on the integrated system, both variants were run with the identical fixture, workload and machine. The "before" build removed only those two options and was rebuilt; the code was then restored and rebuilt.

| Steady phase | Before (`raw`/`nest` removed) | After (current code) | Change |
|---|---|---|---|
| Average | 34.84 ms | 21.45 ms | −38% |
| p90 | 64.28 ms | 26.25 ms | −59% |
| p95 | 74.04 ms | 28.31 ms | **−62% (2.6× faster)** |
| Max | 121.30 ms | 52.81 ms | −56% |
| Server time (`http_req_waiting`, average) | 24.61 ms | 10.62 ms | −57% |
| Transfer time (`http_req_receiving`, average) | 10.08 ms | 10.78 ms | unchanged |
| Achieved throughput (target 40 req/s) | 40.0 req/s (2,400 / 60 s) | 40.0 req/s (2,400 / 60 s) | same |
| Errors / dropped | 0 / 0 | 0 / 0 | |

**Root cause confirmed:**

- **Server time:** the saving is entirely in server time, which is model construction and serialization.
- **Transfer time:** unchanged at about 10 ms for the ~196 KB body.
- **Query plan:** the same plan and index (`population_records_village_year_source_unique`) is used in both variants, so the SQL was not the bottleneck.

**Difference from the original report:** the team's original run (k6 in a separate Docker setup on another machine) saw the unoptimized variant fail its thresholds at a 4.49 s p95 because k6 ran out of VUs. On this faster host, the unoptimized variant stays within the 250 ms target, but the optimization still cuts p95 by 62%. That is the same direction and mechanism, with a different absolute baseline. Both observations are reported, and neither run is discarded.

## Bottleneck analysis for writes

- **Dominant cost:** each write runs `requireAuthentication`, which verifies the JWT and loads the user and role from PostgreSQL. It then runs RBAC and Zod validation, and finally one transaction containing the existence checks, the insert or update, and the audit insert.
- **Slowest step:** `POST /sources` is the slowest (14 ms average) because the citation-uniqueness index (`sources_citation_unique`) is maintained on every insert. That index is what makes duplicate-citation detection race-free, so its cost is intended.
- **No change made:** p95 at 30 writes/s is 16 ms, 19× below the threshold, with no errors and no dropped iterations. Under the prompt's rule (optimize only when measurements justify it), no write-path change was made. In particular, the per-request user lookup is kept: it is what makes role demotion and account deactivation take effect immediately.

## Limitations

- **One run per configuration:** results characterize this host and fixture. Repeated runs and a dedicated load-generator machine would narrow the variance.
- **Shared machine:** the API, PostgreSQL and k6 compete for the same CPU, so the latencies include that contention.
- **No connection-saturation test:** neither scenario exceeds the configured pool (`DB_POOL_MAX=10`). Capacity beyond the measured rates was not tested.
- **Write volume:** the write scenario accumulates up to ~630 rows per run before cleanup. Audit rows are not cleaned up.
