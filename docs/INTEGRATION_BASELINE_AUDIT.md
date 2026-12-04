# Qaryati — Integrated `dev` Baseline Audit & Requirements Traceability

| Item | Value |
|---|---|
| Branch / commit | `dev` @ `fefac07` (Merge `origin/moha` into dev) |
| Team branches vs `dev` | `anas`, `obadayasin`, `Hamza`, `moha`, `thaer`, `main`: **0 commits ahead** — everything is integrated |
| Audit date | 2026-11-30 |
| Spec source | The official PDF (`Qaryati - 2026 Fall.pdf`) was **not available** to this audit. Requirements below come from the spec sections quoted in `docs/PERSON_1_REQUIREMENTS_MATRIX.md`, the README "Course Deliverables", and each module's docs. Rows marked † should be checked against the PDF. |

> **Update (branch `fix/system-wide-auth-rbac`):** D-01, D-02 and D-04 are resolved, and S-02 is now PASS. CORS policy and `WWW-Authenticate` were added. See [SECURITY_ACCESS_CONTROL.md](SECURITY_ACCESS_CONTROL.md). D-03 (privileged account provisioning) remains open.

Status legend: **PASS** = implemented and shown working by a test run or a live HTTP check · **FAIL** = broken or missing · **PARTIAL** = some of it works · **NOT VERIFIED** = code exists but no evidence was run.

---

## 1. Baseline execution (actual results)

Environment: Windows 11, Node v24.14.0, Docker 29.9.3, an isolated `postgres:16-alpine` container (`qaryati-baseline-pg`, `127.0.0.1:55432`), and a disposable DB `qaryati_p5_it_1764460800000_ab12cd34` with the Person 5 safety marker. The team's own `qaryati-db-1` / `qaryati-api-1` containers on 5432 were **not touched**.

| Step | Command | Result |
|---|---|---|
| Install | `npm ci` | ✓ 0 prod vulnerabilities; 21 moderate in dev tooling only |
| Build | `npm run build` (tsc strict) | ✓ exit 0, no errors |
| Migrate | `sequelize-cli db:migrate --env test` | ✓ 21/21 applied |
| Rollback | `db:migrate:undo:all` then `db:migrate` | ✓ all 21 revert and re-apply cleanly |
| Seed | `db:seed:all` on a clean schema → `undo:all` → `seed:all` | ✓ governorates, villages, roles |
| Seed on a DB with rows but no `SequelizeData` | `db:seed:all` after the integration suite | ✗ `Key (name_en)=(Jenin) already exists` (see D-11) |
| Unit + HTTP tests | `jest --runInBand` | ✓ **45/45 suites, 431/431 tests**, 9.8 s |
| Integration tests (real PostgreSQL) | `jest -c jest.integration.config.js` | ✓ **14/14 suites, 132/132 tests**, 0 skipped |
| Coverage (unit) | `jest --coverage` | 88.2 % statements · 74.4 % branches · 71.5 % functions · 88.4 % lines |
| Live black-box smoke test | `node dist/server.js` + curl, **no test doubles** | ✗ 2 critical defects confirmed (D-01, D-02) |

**Key point:** a fully green test suite **does not** mean the integrated system works. The history/heritage/landmark tests wrap the app with `tests/helpers/authenticated-app.js` (`withActor`), which injects a fake `req.authenticatedUser`. That hides the fact that the production routes never authenticate (D-01).

---

## 2. Requirements Traceability Matrix

### 2.1 Functional scope

| ID | Requirement | Owner | Implementation | Verification evidence | Status |
|---|---|---|---|---|---|
| R-01 | Each village is a structured identity record (UUID, timestamps, relations) | P1 | `models/village.model.ts`, `migrations/…000200-create-villages.js` | `village-models.test.js`, `integration/village.integration.test.js` | **PASS** |
| R-02 | Current Arabic name (required) and English name (optional) | P1 | `village-name.model.ts`, `village.service.ts`, unique `(village_id, language)` CURRENT index | `village-service.test.js`, integration | **PASS** |
| R-03 | Alternative, historical, transliteration and former names | P1 | `village_names.type` ENUM (5 types), case-insensitive uniqueness migration `…000400` | `village-name-*.test.js`, `village-name-edge-cases.integration` | **PASS** |
| R-04 | Name meaning / origin | P1 | `villages.name_origin` (≤5000) | `village-http.test.js` | **PASS** |
| R-05 | Administrative affiliation (governorate) | P1 | `governorates` + 16 PCBS seeds, FK RESTRICT | integration, live `GET /villages` | **PASS** |
| R-06 | Local / municipal relationship † | P1/P2 | Not modelled: only `governorate_id`; `nearby_places.related_village_id` is proximity, not administration | — | **FAIL** (gap) |
| R-07 | Search across all name variants, plus filter, sort and paginate villages | P1 | `village.repository.ts` (ILIKE + escape, correlated `literal` subquery for sort) | integration (all 5 types, `%`/`_` literals), live `GET /villages?sort=name` | **PASS** |
| R-08 | Village and name CRUD | P1 | `routes/village.routes.ts` | HTTP + integration | **PASS** functionally / **FAIL** security (D-02) |
| R-09 | Geography: coordinates, elevation, area, location description | P2 | `geographies` (1:1, CHECK ranges), `PUT /geography/:villageId` | `geography-*.test.js`; live PUT → 201 | **PASS** functionally / **FAIL** security (D-02) |
| R-10 | Nearby places (villages, cities, landmarks with distance) | P2 | `nearby_places`, `/nearby-places/:villageId[/:placeId]` | `nearby-place-*.test.js` | **PASS** functionally / **FAIL** security (D-02) |
| R-11 | External API integration (geocoding) with resilience | P2 | `src/external/*` (Nominatim, timeout, retry, throttle, LRU cache), `GET /geography/:id/suggestions` | `geocoding-provider.test.js` (network-free) | **PASS** (live provider not exercised) |
| R-12 | Historical population records with sources | P3 | `population_records` + `sources` (FK RESTRICT, unique village+year+source) | `population-*.test.js`, `population.integration` | **PASS** functionally / **FAIL** security (D-02) |
| R-13 | Source/citation management | P3 | `POST/GET /sources`, uniqueness migration `…000700` | `source-*.test.js` | **PARTIAL**: no GET-by-id, update or delete, no pagination; unauthenticated |
| R-14 | Historical overview and timeline events (partial dates, certainty) | P4 | `historical_overviews` (revisioned), `historical_events`, `utils/partial-date.ts` | `history-*.test.js`, `history.integration` (via `withActor`) | **FAIL** in production: writes always 401 (D-01) |
| R-15 | Heritage items | P4 | `heritage_items`, `POST /heritage`, `GET /heritage/:villageId` | tests via `withActor` only | **FAIL** (D-01); no update/delete † |
| R-16 | Landmarks | P4 | `landmarks`, `POST /landmarks`, `GET /landmarks/:villageId` | tests via `withActor` only | **FAIL** (D-01); no update/delete † |
| R-17 | Audit trail of data changes † | P4 | `audit_logs` + `AuditService` (transactional) | `audit-service.test.js`, `audit.integration` | **PARTIAL**: only history/heritage/landmark record audits, and those writes can't run in production; 9 other write modules emit no audit (D-05) |
| R-18 | Agricultural products | P5 | `/villages/:villageId/agricultural-products` | HTTP, integration, RBAC integration | **PASS** |
| R-19 | Economic activities | P5 | `/economy/:villageId[/:activityId]` | HTTP, `economy.integration` | **PASS** (URL design: D-08) |
| R-20 | Facilities / services | P5 | `/facilities[/:facilityId]` | HTTP, `facilities.integration` | **PASS** |

### 2.2 Security

| ID | Requirement | Implementation | Evidence | Status |
|---|---|---|---|---|
| S-01 | JWT authentication | `auth.service.ts`, `utils/access-token.ts` (HS256, iss/aud/sub, 15 m, ≥32-byte secret), scrypt hasher, dummy-hash anti-enumeration | `auth-*.test.js`, `auth*.integration`; live register/login/me → 201/200/200 | **PASS** |
| S-02 | Role-based authorization (ADMIN/EDITOR/VIEWER) applied consistently to writes | `require-role.ts` (P5 routes), `require-actor.ts` (P4 routes) | live: anon `DELETE /villages/:id` → **204**; EDITOR on `/history` → **401** | **FAIL** (D-01, D-02) |
| S-03 | Privileged account provisioning | Registration always creates VIEWER; no admin seed and no role-management endpoint | live: promotion needed manual SQL | **FAIL** (D-03) |
| S-04 | Input validation and structured errors | Zod `validateRequest` on every route; `error-handler.ts`, `request-body-error.ts` | live 400/404 payloads match the contract | **PASS** |
| S-05 | Secure headers, body limits, brute-force limits | helmet, 1 MB limit, `express-rate-limit` on login/register | `http-security.test.js`, `auth-rate-limit.test.js` | **PASS** (in-memory store only: D-12) |
| S-06 | Secrets and log redaction | `utils/logger.ts` (URL, query, UA, stack redaction), `.env*` gitignored | `logger.test.js` | **PASS** |

### 2.3 Non-functional and engineering requirements

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| N-01 | Relational DB plus ORM (PostgreSQL, Sequelize) | 21 migrations, model registry `models/index.ts` | **PASS** |
| N-02 | Selected raw/native SQL data access † | One `literal()` correlated subquery (`village.repository.ts:94`); everything else is ORM; raw SQL elsewhere is DDL in migrations | **PARTIAL** (D-10) |
| N-03 | Versioned REST API `/api/v1` | `routes/index.ts` | **PASS** |
| N-04 | Consistent REST resource design | Mixed patterns (D-08) | **PARTIAL** |
| N-05 | Pagination on list endpoints | Villages, agri, economy, facilities, heritage, history, landmarks: yes. Population, sources, nearby-places: no | **PARTIAL** (D-09) |
| N-06 | Migrations, no `sync()`, reversible | Rollback verified live | **PASS** |
| N-07 | Safe, idempotent seeders | Clean-DB seed/undo/reseed OK; governorate seeder not idempotent (D-11) | **PARTIAL** |
| N-08 | Layered architecture (Route→Validator→Controller→Service→Repository→Model) | Every module follows it; services take repositories through constructor DI | **PASS** |
| N-09 | Docker for consistent startup | `Dockerfile` (multi-stage, non-root), `docker-compose.yml` (health checks) | **PASS** (geocoder env not wired: D-13) |
| N-10 | Automated tests (unit, HTTP, integration) | 563 tests green | **PASS**, but the masking double hides D-01 (D-04) |
| N-11 | Structured logging with correlation IDs | `utils/logger.ts` | **PASS** |
| N-12 | Performance test with before/after analysis (k6) | `performance/population-history.js`, `docs/population-performance.md` (p95 4.49 s → 56 ms) | **NOT VERIFIED** (k6 not re-run here) |

### 2.4 Documentation deliverables

| ID | Deliverable | Evidence | Status |
|---|---|---|---|
| D-A | API documentation (API-Dog/OpenAPI) covering the **whole** API | `docs/openapi.yaml` (health, villages, names) plus `docs/person5.openapi.yaml` (auth, agri, economy, facilities). Geography, nearby-places, sources, population, history, heritage and landmarks are only in Markdown | **PARTIAL** (D-07) |
| D-B | Architecture diagram | Mermaid in `VILLAGE_CORE_DOCUMENTATION.md` (Person 1 scope only) | **PARTIAL** |
| D-C | Database ERD | Same file, covers Village Core tables only | **PARTIAL** (out of date: 18 tables now exist) |
| D-D | ≥3 ADRs | `docs/ADR.md` (3) plus `docs/adr/*.md` (3) = 6 | **PASS** |
| D-E | Security and configuration decisions | Spread across module docs and README; no consolidated doc | **PARTIAL** |
| D-F | Performance measurements before/after | `docs/population-performance.md` | **PASS** (as documented) |

**Tally (44 rows):** PASS 23 · PASS functionally but FAIL on security 4 (R-08, R-09, R-10, R-12) · PARTIAL 10 · FAIL 6 · NOT VERIFIED 1.

---

## 3. Defect register (ranked)

| ID | Severity | Type | Defect | Evidence | Root cause | Fix direction (preserves existing work) |
|---|---|---|---|---|---|---|
| **D-01** | Critical | Integration | Every `POST /history`, `/heritage`, `/landmarks` returns **401 even with a valid EDITOR JWT** | Live: EDITOR token → 401 on all three | `requireWriteAccess` reads `req.authenticatedUser`, but these routes never mount `requireAuthentication`. That was fine while P4 pre-dated P5's merge, but no one wired it after integration | Add `requireAuthentication` before `requireWriteAccess` in `history/heritage/landmark.routes.ts`. Optionally replace `requireWriteAccess` with `requireRole('ADMIN','EDITOR')` to have one RBAC mechanism. Add real-JWT integration tests |
| **D-02** | Critical | Security | Anonymous create/update/delete on **villages, village names, geography, nearby places, sources, population** | Live: anon `PATCH /villages/:id` → 200, anon `DELETE /villages/:id` → **204** (cascades to every child table), anon `POST /sources` → 201, anon `PUT /geography/:id` → 201 | P1–P3 modules were built before auth existed; auth was never retrofitted | Add `requireAuthentication` + `requireRole('ADMIN','EDITOR')` to every mutating route. Keep GETs public. Update HTTP tests to send tokens |
| **D-03** | High | Missing requirement | No way to get an EDITOR/ADMIN account | Register is hard-wired to VIEWER; `seed-roles` seeds roles only; no role endpoint | Bootstrap gap between auth and RBAC | Add an env-driven bootstrap-admin seeder (no hard-coded credentials) and an ADMIN-only `PATCH /users/:id/role` |
| **D-04** | High | Test integrity | Test double `withActor` bypasses authentication, so the P4 suites can't detect D-01 | `tests/helpers/authenticated-app.js` | Stub kept after P5 merged | Replace it with real token issuance in integration tests; keep the double only for pure unit tests |
| **D-05** | High | Architecture / requirement † | Audit trail covers 3 of 12 write modules | `grep auditService src` shows only history/heritage/landmark | Shared service was never adopted by other modules | Inject `AuditService` into the village, name, geography, nearby, source, population, agri, economy and facility services, inside their transactions |
| **D-06** | Medium | Architecture | Two incompatible source models: P3 uses normalized `sources` table + FK; P4 stores free-form JSONB `sources` arrays | migrations `…000500`, `…000200-historical-overviews` etc. | No shared contract | Long term: P4 references `sources.id`. Short term: document it and validate the JSONB shape against the same rules |
| **D-07** | Medium | Docs | OpenAPI is split in two and misses 7 modules | §2.4 | Per-person docs | Merge into one `docs/openapi.yaml`, add the missing paths, extend `openapi-contract.test.js` |
| **D-08** | Medium | REST consistency | Village-owned resources use 4 different URL styles: `/villages/:id/agricultural-products`, `/economy/:villageId/:activityId`, `/facilities?villageId=`, `/history/:villageId` + `POST /history` (villageId in body). `/population/:villageId` (GET) and `/population/:id` (PUT/DELETE) reuse the same segment with different meanings | `routes/*.ts` | No agreed URL convention | Agree on `/villages/:villageId/<resource>` and keep the current paths as aliases to avoid breaking clients; not a blocker |
| **D-09** | Medium | Requirement | No pagination on `GET /population/:villageId`, `GET /sources`, `GET /nearby-places/:villageId` | validators | — | Reuse `common.validator` pagination + `sendSuccess` meta |
| **D-10** | Low † | Requirement | Raw-SQL demonstration is thin (one `literal` subquery) | `village.repository.ts:94` | — | Add one or two justified `sequelize.query` cases (for example a village summary aggregate) with parameter binding |
| **D-11** | Low | Data | Governorate seeder fails when rows exist without `SequelizeData` (for example after integration tests) | Live seed error | Plain `bulkInsert` | `ON CONFLICT (name_en) DO NOTHING` |
| **D-12** | Low | Security | Rate-limiter store is in-memory (resets on restart, per-process) | `auth-rate-limit.ts` | — | Document it; a shared store is optional |
| **D-13** | Low | Config | `GEOCODER_*` variables missing from `.env.example` and `docker-compose.yml` (defaults apply) | grep | — | Add them with comments |
| **D-14** | Low | Docs | README says "Open a PR to `main`", which conflicts with the team's `dev` integration flow. README links only 2 of 5 module docs | README | — | Update the workflow section and the docs index |
| **D-15** | Low | Requirement † | No municipal/local-authority relationship (R-06) | schema | — | Add `local_authority`/`municipality` to villages after checking the PDF |
| **D-16** | Info | Maintainability | Duplicate migration timestamp prefixes (`20261124000100` ×2, `…000200` ×3, `…000300` ×2, `…000400` ×2, `…000500` ×2) | `migrations/` | Parallel branches | Works (order is alphabetical, FKs only target villages/roles), but new migrations should use unique stamps. Never rename applied ones |

---

## 4. Architecture assessment

- **Layering and SOLID: good.** Every module has a route, validator, controller, service, repository and model. Services take repositories through constructor DI (they're tested with mocks). Errors go through `AppError`, and responses through `sendSuccess`.
- **Cohesion: good per module.** Coupling: modules only share `villages` (FK) and the models registry. The weak spots are cross-cutting concerns that were each implemented once and not adopted team-wide: authN/authZ (two guards, applied to 5 of 12 modules), audit (1 of 5 owners), sources (two models), OpenAPI (two files).
- **Repair order for the next tasks:** D-01 → D-02 → D-03 → D-04 (these four together make the system secure and usable) → D-05 → D-07 → D-09 → the rest.

---

## 5. Reproducing this baseline

```powershell
docker run -d --name qaryati-baseline-pg -e POSTGRES_USER=qaryati -e POSTGRES_PASSWORD=<pw> -e POSTGRES_DB=qaryati -p 127.0.0.1:55432:5432 postgres:16-alpine
```

Create DB `qaryati_p5_it_<13 digits>_<8 hex>`, insert the row into `public.qaryati_person5_test_guard(database_name, purpose, marker_token)` with purpose `PERSON5_DISPOSABLE_INTEGRATION_TESTS_ONLY`, then set `.env.test` with `DB_PORT=55432`, `DB_TEST_NAME`, `JWT_SECRET`, `PERSON5_TEST_DB_MARKER_TOKEN` and `PERSON5_TEST_DB_CONFIRM=ALLOW_DESTRUCTIVE_PERSON5_TESTS:<db>`.

```powershell
npm ci; npm run build
npx cross-env NODE_ENV=test sequelize-cli db:migrate --env test
npx cross-env NODE_ENV=test jest --runInBand
npx cross-env NODE_ENV=test jest --config jest.integration.config.js --runInBand
```
