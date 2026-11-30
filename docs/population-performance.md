# Population history performance

> Re-verified on the integrated system on 2026-11-30, together with the mandatory authenticated write scenario: see [PERFORMANCE.md](PERFORMANCE.md).

## Reproduce the benchmark

Use a disposable PostgreSQL test database. Set `NODE_ENV=test` in your shell and supply `DB_TEST_NAME` and the test connection variables in your shell or your local `.env.test`. The test database must differ from `DB_NAME`. Run these commands from the repository root after installing the project's pinned dependencies.

```sh
node scripts/verify-test-database.js
npm run db:migrate -- --env test
npx --no-install tsx scripts/population-performance.ts seed
npx --no-install tsx scripts/population-performance.ts explain
npm run start:dev
```

In another terminal, run k6 against that test API.

```sh
k6 run -e BASE_URL=http://127.0.0.1:3000 -e VILLAGE_ID=089c75b1-6f4d-442a-af37-000000000001 performance/population-history.js
```

After the run, stop the test API and remove the fixtures with `npx --no-install tsx scripts/population-performance.ts cleanup` using the same test connection. Keep integration tests off this database while the benchmark is running to avoid affecting the measurements.

The dataset has 50 synthetic villages, five sources, and 100 years per village. Each source has one estimate per village and year, for 25,000 records overall and 500 on the measured route. The k6 setup checks the response and its record count before starting. Set `EXPECTED_RECORDS` explicitly when using a different fixture.

The load warms up at 10 requests per second for 10 seconds, then schedules 40 requests per second for 60 seconds. Thresholds for the steady phase are p95 below 250 ms, errors below 1%, zero dropped iterations, and at least 2,380 completed requests. Compute steady throughput by dividing the `steady_requests` count by 60 seconds.

The current code runs the optimized variant. To reproduce the original variant in a separate test copy, omit `raw: true` and `nest: true` from `PopulationRepository.findByVillage`, restart the test API, and use the same database and k6 command.

## Baseline query plan

The fixture ran with PostgreSQL 16 Alpine and Node.js 22.23.5 in local Linux containers on Docker Desktop for Windows. The script captured the SELECT emitted by Sequelize, then ran `EXPLAIN (ANALYZE, BUFFERS)` on that statement after gathering statistics.

- The history query fetched 500 rows and their sources with one inner join. The endpoint makes one additional query to verify that the village exists. Query count stays constant as the result grows.
- PostgreSQL used a bitmap index scan on `population_records_village_year_source_unique` for the village filter, followed by a hash join to the five sources and an in-memory quicksort by year and source ID. The sort used 107 kB.
- Planning took **1.483 ms** and execution took **1.920 ms**. The execution hit 14 shared buffers.

## HTTP baseline and diagnosis

k6 0.57.0 ran in Docker alongside the API and PostgreSQL. Under the steady load, the API completed 1,904 requests (**31.73 requests/s**) with a **2.12 s mean**, **4.49 s p95**, and **0.00% HTTP errors**. k6 dropped 496 scheduled iterations after reaching its 80-VU ceiling. Throughput and latency missed the thresholds, even though every completed request returned 200.

To check where the API spent time, a local probe alternated 40 reads with Sequelize model instances and 40 reads with plain nested rows, using the same query and 500-row response. The driver query median was **5.00 ms** in both cases. The median read-plus-JSON time fell from **17.28 ms** to **10.06 ms** with plain rows. The serialized responses were structurally identical and both were 196,001 bytes. This identified model construction and serialization as measurable application overhead. The probe did not isolate every contributor to latency under concurrent load.

The read repository now uses Sequelize's `raw: true` and `nest: true` options to skip model construction while preserving the nested source in JSON. It still uses the Sequelize join and the original filter and ordering. The query plan and probe supported keeping the existing index and SQL.

## Same load after optimization

- **Latency:** 24.97 ms mean and 56.22 ms p95 in the steady phase.
- **Completed throughput:** 2,401 steady requests over a nominal 60-second window, approximately 40 requests/s.
- **HTTP error rate:** 0.00% (0 of 2,401 steady requests).
- **Dropped iterations:** 0. All configured thresholds passed.

The follow-up `EXPLAIN` showed the same plan and 14 shared buffer hits, with 0.672 ms planning time and 1.627 ms execution time.

Both runs used the same endpoint, fixture, k6 configuration, and local Docker setup. Results characterize one synthetic 500-row response on this machine. The comparison consists of one run per configuration, and latency on a production-sized dataset or a different host may differ.
