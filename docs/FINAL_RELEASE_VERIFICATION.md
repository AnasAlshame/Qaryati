# Qaryati — Final Release Verification

| Item | Value |
|---|---|
| Date | 2026-11-30 |
| Baseline | `dev` @ `fefac07` (all five team branches integrated; audit in [INTEGRATION_BASELINE_AUDIT.md](INTEGRATION_BASELINE_AUDIT.md)) |
| Release branch | `fix/system-wide-auth-rbac` (fast-forward of `dev`, 6 commits); `main` untouched |
| Requirements source | The official PDF was **not available** to the verifier. Requirements are taken from the specification sections quoted in the repository (Person 1 matrix, README course deliverables, module docs). Rows marked † should be confirmed against the PDF. |
| Environment | Windows 11, i7-12700H, 15.7 GB RAM. Node 24.14 (host) / Node 22.23 (image). PostgreSQL 16.16 and k6 0.57.0 in Docker Desktop 29.9.3. |

## 1. Release qualification — actual results

| # | Check | Command / method | Result |
|---|---|---|---|
| 1 | Clean install | `rm -rf node_modules; npm ci` | ✓ |
| 2 | Build | `npm run build` (tsc, strict) | ✓ exit 0, 0 errors |
| 3 | Dependency audit | `npm audit --omit=dev` / `npm audit` | ✓ **0** production vulnerabilities. 21 moderate in dev tooling only (Jest chain and `sequelize-cli → js-beautify → minimatch/glob`); fixes require `--force` major downgrades. Not shipped: the production image installs with `--omit=dev`. |
| 4 | Fresh database | New marked database, `db:migrate` + `db:seed:all` | ✓ 24/24 migrations, 3/3 seeders. Earlier fresh-database check: full `undo:all` (24 down) and re-apply ✓ |
| 5 | Unit, HTTP and contract tests | `npx cross-env NODE_ENV=test jest --runInBand` | ✓ **49/49 suites, 514/514 tests** (14.0 s) |
| 6 | PostgreSQL integration tests | `jest -c jest.integration.config.js --runInBand` | ✓ **18/18 suites, 177/177 tests** (36.8 s). Re-run on the same (dirty) database: 177/177 ✓ (no order dependence) |
| 7 | OpenAPI validation | `npm run docs:openapi:validate` | ✓ Spectral (OAS ruleset) **0 errors / 0 warnings**; swagger-parser **valid**. Drift test: committed spec equals generated ✓ |
| 8 | Fresh Docker deployment | `docker compose -p qaryati-release up -d --build` (isolated project, ports and volumes) | ✓ db healthy → api: 24 migrations + 3 seeders → `healthy`; `/health` 200 |
| 9 | Restart | `docker compose restart api` | ✓ "No migrations were executed", seeders skipped, `healthy` again |
| 10 | Production image | `docker build --target production`; run against the release database | ✓ user `qaryati` (non-root), Node 22.23.5, dev dependencies absent; `/health` 200; HSTS + CSP headers; anonymous write 401; malformed JSON returns 400 without a stack trace |
| 11 | Admin bootstrap | `npm run admin:bootstrap:dev` in the container, run twice | ✓ "Created ADMIN account …", then "already exists; nothing changed" |
| 12 | End-to-end workflow, all five modules, real JWT | `node scripts/e2e-smoke.js` against the deployment | ✓ **43/43 checks** (see §3) |
| 13 | External API, success | live `GET /geography/:id/suggestions?q=Birzeit` → Nominatim | ✓ 200, 1 suggestion |
| 14 | External API, failure | live API with `GEOCODER_BASE_URL=http://127.0.0.1:9`, timeout 1 s, 1 retry | ✓ 502 `EXTERNAL_SERVICE_UNAVAILABLE` (structured) in 1.04 s; API `/health` still 200. Timeout, retry, 429, invalid payload and cache cases: unit tests in `geocoding-provider.test.js` ✓ |
| 15 | k6 read-heavy scenario, final build | `performance/population-history.js` | ✓ 2,401 requests at 40 req/s, avg 19.29 ms, **p95 24.69 ms**, 0% errors, 0 dropped |
| 16 | k6 authenticated write scenario, final build | `performance/authenticated-writes.js` | ✓ 1,803 writes at 30 writes/s, avg 9.39 ms, **p95 14.44 ms**, 0% errors, checks 100% |
| 17 | Read optimization before/after | same workload with `raw`/`nest` removed | ✓ reproduced: p95 74.04 → 28.31 ms (−62%); server time 24.61 → 10.62 ms |
| 18 | Repository hygiene | `git ls-files` secret/env scan, credential pattern grep, `git status --ignored` | ✓ no secrets or env files tracked; `.env.test`, `dist/`, `coverage/`, `node_modules/` ignored |

Raw k6 summaries: [`performance/results/`](../performance/results/). Methodology, environment and analysis: [PERFORMANCE.md](PERFORMANCE.md).

## 2. Requirements traceability matrix

**PASS**: implemented and verified by the evidence listed.

### Functional scope

| ID | Requirement | Implementation | Verification evidence | Status |
|---|---|---|---|---|
| R-01 | Structured village identity | `villages` (UUID, FKs, timestamps) | `village-models`, `village.integration`, E2E | PASS |
| R-02 | Current Arabic name (required) and English name | `village_names` CURRENT, unique per language | `village-service`, `village.integration` | PASS |
| R-03 | Alternative, historical, transliteration and former names | `village_names.type` (5 types), case-insensitive uniqueness | `village-name-*`, `village-name-edge-cases.integration`, E2E #15 | PASS |
| R-04 | Name meaning or origin | `villages.name_origin` | `village-http`, audit-coverage | PASS |
| R-05 | Administrative affiliation: governorate | 16 PCBS governorates, FK RESTRICT, `GET /governorates` | `administrative-structure.integration`, E2E #9–10 | PASS |
| R-06 | Local or municipal relationship † | `local_authorities` + composite FK (same governorate, enforced by PostgreSQL), `/local-authorities`, village `localAuthorityId` filter ([ADR](adr/local-authority-composite-key.md)) | `administrative-structure.integration` (including a raw-SQL bypass attempt), E2E #13–14 | PASS (was FAIL) |
| R-07 | Search across all names; filter, sort, paginate | ILIKE with escaping, correlated raw SQL sort, whitelists | `village.integration` (all 5 name types, `%`/`_` literals), E2E #16–17 | PASS |
| R-08 | Village and name CRUD | `/villages`, `/villages/:id/names` | HTTP, integration, E2E | PASS (now authorized and audited) |
| R-09 | Geography: coordinates, elevation, area, description, provenance | `geographies` with CHECKs, `coordinatesSource` | `geography-*`, audit-coverage, E2E #18 | PASS |
| R-10 | Nearby places with distances | `nearby_places`, related-village rules | `nearby-place-*`, audit-coverage, E2E #19 | PASS |
| R-11 | External API with resilience | `GeocodingProvider` interface; Nominatim with timeout, retry, throttle, LRU cache, Zod response validation | unit tests; live success (#13) and failure (#14) | PASS |
| R-12 | Historical population with sources; conflicting estimates kept | `population_records` unique (village, year, source) → `sources` | `population.integration`, audit-coverage, E2E #21–25 | PASS |
| R-13 | Source and citation management | `POST/GET /sources` (paginated, searchable, duplicate-citation protection) | `source-*`, `population.integration` | PASS |
| R-14 | Historical overview (revisions) and timeline (partial dates, certainty) | `historical_overviews`, `historical_events` | `history.integration` with real JWT, E2E #26 | PASS (was FAIL: writes always 401) |
| R-15 | Heritage items | `heritage_items` | `heritage-landmark.integration`, E2E #27 | PASS (was FAIL) † create and read only |
| R-16 | Landmarks | `landmarks` (optional paired coordinates) | `heritage-landmark.integration`, E2E #28 | PASS (was FAIL) † create and read only |
| R-17 | Audit trail of important changes † | Transactional, append-only (database trigger), all 16 write paths; `GET /audit-logs` ([ADR](adr/transactional-append-only-audit.md)) | `audit.integration`, `audit-coverage.integration` (attribution, diff, rollback per module, tamper attempts), E2E #33–40 | PASS (was PARTIAL) |
| R-18 | Agricultural products | `/villages/:villageId/agricultural-products` | HTTP, integration, RBAC, E2E #29 | PASS |
| R-19 | Economic activities | `/economy/:villageId` | HTTP, integration, E2E #30 | PASS |
| R-20 | Facilities and services | `/facilities` | HTTP, integration, E2E #31 | PASS |

### Security

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| S-01 | JWT authentication (HS256, iss/aud/sub, 15 min, ≥ 32-byte secret) | `access-control.integration` (15 forged or invalid token cases), E2E #1–2 | PASS |
| S-02 | RBAC on every write; authentication before authorization and audit | `access-policy.ts`; route inventory guard (58 endpoints, mutation-tested); 401/403 on every protected endpoint with no database change ([ADR](adr/central-access-policy.md)) | PASS (was FAIL) |
| S-03 | Privileged account provisioning | `admin:bootstrap` CLI (environment credentials, idempotent, audited); ADMIN `PATCH /users/:id`; self-lockout protection | PASS (was FAIL) |
| S-04 | Validation and structured errors | Zod strict schemas; uniform envelope; FK violation → 409 | PASS |
| S-05 | Security headers, body limit, brute-force limits, CORS | helmet (HSTS in production), 1 MB, login/register rate limits, exact-origin CORS allowlist | PASS |
| S-06 | Secrets and logging | Validated environment, no secrets tracked, redacting structured logger (now also used by the external provider) | PASS |
| S-07 | Password storage and enumeration resistance | scrypt N=32768 with unique salt; identical 401 for unknown email, wrong password and inactive account | PASS |
| S-08 | Inactive accounts and demotion take effect immediately | Per-request database reload; integration tests and E2E #41–42 | PASS |

### Engineering

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| N-01 | Relational database + ORM | PostgreSQL 16, Sequelize 6, 19 tables | PASS |
| N-02 | Selected native/raw SQL † | Correlated raw subquery for multilingual sorting (`village.repository.ts`); raw DDL for partial and expression indexes, composite FK and PL/pgSQL trigger; `EXPLAIN (ANALYZE, BUFFERS)` tooling | PASS † |
| N-03 | Versioned REST API | `/api/v1` | PASS |
| N-04 | REST conventions | Resource URLs, correct methods and status codes (201/204/401/403/404/409); one documented legacy quirk (`/population/{id}`) | PASS with documented limitation |
| N-05 | Pagination on collection endpoints | All large collections; population history returns the full series by design (bounded per village; benchmarked at 500 rows) | PASS |
| N-06 | Migrations, reversibility, fresh initialization | 24 migrations; `undo:all` and re-apply; fresh database ✓ | PASS |
| N-07 | Safe, idempotent seeders | Re-run on populated database ✓ (integration test); Docker restart ✓ | PASS |
| N-08 | Layered architecture, SOLID, cohesion, coupling | [ARCHITECTURE.md](ARCHITECTURE.md); constructor DI in every service; shared validators and logger | PASS |
| N-09 | Docker | Compose deployment + restart ✓; production image ✓ | PASS |
| N-10 | Automated tests | 514 unit/HTTP/contract + 177 integration; no test doubles in the authentication path | PASS |
| N-11 | Logging and correlation | Structured JSON, request IDs, redaction | PASS |
| N-12 | Performance testing with before/after analysis | Two k6 scenarios executed twice; optimization reproduced | PASS |

### Documentation deliverables

| ID | Deliverable | Evidence | Status |
|---|---|---|---|
| D-A | API documentation for the whole API | Generated OpenAPI 3.1 (58 operations), live `/api/v1/openapi.json`, validated | PASS |
| D-B | Architecture diagram | [ARCHITECTURE.md](ARCHITECTURE.md) §1–2 | PASS |
| D-C | Database ERD | [ARCHITECTURE.md](ARCHITECTURE.md) §4 (all tables, delete rules, integrity rules) | PASS |
| D-D | ≥ 3 ADRs | 10 ADRs ([ADR.md](ADR.md) + [adr/](adr/)) | PASS |
| D-E | Security and configuration decisions | [SECURITY_ACCESS_CONTROL.md](SECURITY_ACCESS_CONTROL.md), README configuration table | PASS |
| D-F | Performance measurements before/after | [PERFORMANCE.md](PERFORMANCE.md) + raw results | PASS |

**Tally:** 46 requirements. 46 PASS (one with a documented limitation). 5 marked † for confirmation against the PDF.

## 3. End-to-end evidence (Docker deployment, real JWT)

`ALL 43 CHECKS PASSED`. Abbreviated:

- **Accounts and access:**
  - ADMIN login (900 s token).
  - Editor and viewer self-register; a self-assigned role is rejected.
  - ADMIN promotes the editor.
  - Anonymous write → 401; viewer write → 403.
- **Village Core and administrative structure:** local authority, village linked to it, historical name, search by historical name.
- **Geography:** verified coordinates, nearby city, live Nominatim suggestion.
- **Population:** source, estimate, correction; public series with its citation.
- **History, heritage, landmarks:** timeline event (approximate, PROBABLE), heritage item, landmark.
- **Agriculture, economy, facilities:** one record each.
- **Authorization and audit:**
  - Editor cannot delete a village or read the audit trail.
  - The ADMIN audit view covers all 11 entity types, every entry attributed to the real editor.
  - ADMIN deletes the village (cascade); its audit trail survives, and the deletion is attributed to the ADMIN.
- **Deactivation:** the editor's existing token is rejected immediately.
- **OpenAPI:** served, version 3.1.0.

## 4. Defects found and fixed

| Baseline ID | Defect | Fix | Commit |
|---|---|---|---|
| D-01 | History, heritage and landmark writes returned 401 for everyone | Shared `requireEditor` chain | `e0da5f6` |
| D-02 | Anonymous create/update/delete in 6 modules (anonymous village delete returned 204) | Every write route protected; village delete ADMIN-only | `e0da5f6` |
| D-03 | No way to create EDITOR or ADMIN accounts | Bootstrap CLI + ADMIN user management | `cf44496` |
| D-04 | Test double bypassed authentication and hid D-01 | Real signed JWTs in all tests; route inventory guard | `e0da5f6` |
| D-05 | Audit covered 3 of 12 write modules, and the audit table was mutable | Transactional audit on all writes; append-only trigger; read API | `cf44496` |
| D-07 | Split, partial OpenAPI (7 modules missing; one spec falsely asserted "no auth") | Generated unified spec + drift tests | `7888a0d` |
| D-09 | Unpaginated sources list | Pagination and search | `cf44496` |
| D-11 | Governorate seeder failed on a populated database | `ON CONFLICT DO NOTHING` | `cf44496` |
| D-13 | Geocoder and log variables undocumented | `.env.example`, README | `83362a9` |
| D-14 | README described the wrong workflow and lacked doc links | Rewritten | `7888a0d` |
| D-15 | No municipal relationship | Local authorities (R-06) | `cf44496` |
| New | Unrouted `geocodeAndSave` auto-saved geocoder results (contradicting the ADR) and had a hard-coded "Salem" fallback | Removed | `cf44496` |
| New | External provider bypassed the redacting logger | Shared logger | `83362a9` |
| New | Duplicated bilingual name validation in 5 validators | Shared factories | `83362a9` |
| New | Foreign-key violations surfaced as 500 | 409 `REFERENCE_CONFLICT` | `83362a9` |
| New | No CORS policy; 401s lacked a `WWW-Authenticate` header | Exact-origin allowlist; RFC 6750 header | `e0da5f6` |

## 5. Engineering decisions (summary)

- **One access policy:** a central policy and permission matrix drive routes, tests and OpenAPI. Roles are reloaded per request ([ADR](adr/central-access-policy.md)).
- **Audit:** transactional and append-only for every write. A failure to store the audit entry rolls the change back ([ADR](adr/transactional-append-only-audit.md)).
- **Local authorities:** linked through a composite FK so PostgreSQL enforces the same-governorate rule ([ADR](adr/local-authority-composite-key.md)).
- **OpenAPI:** generated from the Zod validators to prevent drift; existing operationIds and component names kept ([ADR](adr/generated-openapi-from-validators.md)).
- **No performance changes without evidence:** no write-path optimization was made, because 30 writes/s at 14 ms p95 sits 20× below the threshold.

## 6. Remaining limitations (honest list)

1. **Specification not available:** requirements marked † (R-06, R-15/R-16 update and delete, R-17 scope, N-02) were interpreted from the repository's quotations.
2. **Heritage, landmarks and timeline events have create and read only**, as Person 4 designed them. Overviews are revisioned. If the PDF requires editing or deleting these items, add PATCH/DELETE with audit.
3. **Two provenance models coexist:** population uses the normalized `sources` table, while history, heritage and landmarks use structured JSON references. This is documented ([ARCHITECTURE.md §4](ARCHITECTURE.md)); unifying them would be a schema change across Person 4's module.
4. **`/population/{id}` legacy quirk:** it means a village ID on GET and a record ID on PUT/DELETE. It is kept for compatibility and documented in OpenAPI.
5. **Mixed URL styles for village-owned resources:** for example `/economy/:villageId` versus `/villages/:villageId/agricultural-products`. These were left unchanged to avoid breaking existing clients.
6. **In-memory rate limiting and geocoder cache:** both are per process, so a shared store is needed if the API is scaled horizontally.
7. **Production migrations need the development dependencies:** `sequelize-cli` is a dev dependency, so migrations run as a release step from the development target or CI.
8. **Benchmark scope:** both k6 scenarios ran on one shared machine, once per configuration.
9. **Unmerged releases:** the five feature branches remain as history. This release is a fast-forward of `dev` and has not been merged into `main`.

## 7. Verdict

**READY for review on `dev`.** Every requirement identifiable from the repository has implementation and verification evidence. All quality gates pass: build, 514 + 177 tests, OpenAPI, Docker deployment and restart, production image, live end-to-end workflow, and both k6 scenarios. Final sign-off depends on confirming the † items against the official PDF and deciding item 2 of §6. `main` must only be updated through a reviewed `dev → main` pull request.
