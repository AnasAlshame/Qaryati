# Qaryati — Palestinian Villages Knowledge Platform (Backend)

API-centric backend that organizes structured, sourced information about Palestinian villages: identity and multilingual names, administrative affiliation, geography and nearby places, historical population, history, heritage, landmarks, agriculture, economy and facilities.

Advanced Software Engineering — Fall 2026 (Dr. Amjad AbuHassan).

| | |
|---|---|
| Runtime | Node.js 22, TypeScript (strict), Express 5 |
| Data | PostgreSQL 16, Sequelize 6, 24 reversible migrations |
| Validation / docs | Zod 4 → generated OpenAPI 3.1 |
| Security | JWT (HS256, 15 min) + database-backed RBAC, scrypt passwords, rate limiting, CORS allowlist, helmet |
| Quality | Jest + Supertest (unit, HTTP, contract) and real-PostgreSQL integration tests, k6 performance tests |
| Delivery | Docker multi-stage image, Docker Compose |

## Documentation

| Topic | Document |
|---|---|
| Architecture, layers, module boundaries, ERD, transactions, audit, external API, deployment | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| API reference (OpenAPI 3.1, every endpoint) | [docs/openapi.yaml](docs/openapi.yaml), or live at `GET /api/v1/openapi.json` |
| Authentication, roles, permission matrix, token/password policy, CORS | [docs/SECURITY_ACCESS_CONTROL.md](docs/SECURITY_ACCESS_CONTROL.md) |
| Who may create/edit/verify/remove each information type; conflicting, incomplete and unverified data | [docs/DATA_GOVERNANCE.md](docs/DATA_GOVERNANCE.md) |
| Performance tests and measured results | [docs/PERFORMANCE.md](docs/PERFORMANCE.md) |
| Web-sourced sample data for 15 villages (unverified) and how to load it | [docs/VILLAGE_SAMPLE_DATA.md](docs/VILLAGE_SAMPLE_DATA.md) |
| Architecture Decision Records | [docs/ADR.md](docs/ADR.md) and [docs/adr/](docs/adr/) |
| Module guides | [Village Core](docs/VILLAGE_CORE_DOCUMENTATION.md) · [Geography & External API](docs/geography-external-api.md) · [Population & Sources](docs/population-api.md) · [History, Heritage, Landmarks & Audit](docs/history-heritage-landmarks.md) |
| Final release verification | [docs/FINAL_RELEASE_VERIFICATION.md](docs/FINAL_RELEASE_VERIFICATION.md) |

## Quick start (Docker)

**Requirements:** Git, Docker Desktop.

```powershell
git clone https://github.com/AnasAlshame/Qaryati.git
cd Qaryati
Copy-Item .env.example .env
```

Edit `.env` and set at least these:

- `DB_PASSWORD`: a local password.
- `JWT_SECRET`: a random value of 32+ bytes. Generate one with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Then start the stack:

```powershell
docker compose up --build
```

Compose starts PostgreSQL and the API, applies migrations and seeders (16 governorates, sample villages, roles), and reloads code on change.

- API: `http://localhost:3000/api/v1`. Health: `/api/v1/health`. OpenAPI: `/api/v1/openapi.json`.
- Browser test console: `http://localhost:8090`. It covers every module, roles, and the audit log; see [frontend/README.md](frontend/README.md).
- Stop with `docker compose down`. Do **not** add `--volumes` unless you want to erase your local database.

### Create the first administrator

Self-registration always creates a VIEWER. Create the first ADMIN once per environment. Credentials come only from the environment:

```powershell
docker compose exec -e BOOTSTRAP_ADMIN_EMAIL=admin@example.org -e BOOTSTRAP_ADMIN_PASSWORD="<12+ chars>" api npm run admin:bootstrap:dev
```

The ADMIN then promotes editors with `PATCH /api/v1/users/:id {"role": "EDITOR"}`.

### Typical flow

```http
POST /api/v1/auth/login          {"email": "...", "password": "..."}   → data.accessToken
GET  /api/v1/governorates                                              (public)
POST /api/v1/villages            Authorization: Bearer <token>         (EDITOR or ADMIN)
GET  /api/v1/villages?search=دير&sort=name                             (public)
```

## Configuration

Startup validates every variable and stops with a clear message if one is invalid.

| Variable | Purpose | Default |
|---|---|---|
| `NODE_ENV` | `development`, `test` or `production` | `development` |
| `PORT` | HTTP port | `3000` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | PostgreSQL connection (Compose sets `DB_HOST=db`) | `DB_PORT=5432` |
| `DB_TEST_NAME` | Isolated integration-test database (must differ from `DB_NAME`) | — |
| `DB_SSL`, `DB_POOL_MAX`, `DB_LOGGING` | TLS (verified certificates), pool size (≤ 50), SQL logging | `false`, `10`, `false` |
| `JWT_SECRET` | HS256 signing secret, ≥ 32 bytes; required | — |
| `CORS_ALLOWED_ORIGINS` | Comma-separated exact browser origins; empty allows no cross-origin access | empty |
| `LOG_LEVEL` | `debug`, `info`, `warn` or `error` | `info` |
| `GEOCODER_*` | Nominatim base URL, User-Agent, timeout, retries, interval, cache (see `.env.example`) | Values follow the provider usage policy |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` | One-time admin creation only; remove after use | — |

Never commit `.env` or `.env.test`; both are gitignored.

## Development commands

```powershell
npm ci                       # install exactly the locked dependencies
npm run build                # TypeScript compile (strict)
npm test                     # unit, HTTP and contract tests (no database needed)
npm run docs:openapi         # regenerate docs/openapi.yaml after API changes
npm run docs:openapi:validate  # Spectral + swagger-parser validation
npm run db:migrate           # apply migrations
npm run db:migrate:status
npm run db:seed              # seed governorates, sample villages, roles
```

### Integration tests (real PostgreSQL)

Integration tests write to and truncate tables, so they run only against a disposable test database. Person 5's suites also require a marked database, which is a deliberate safety guard:

1. Create the database. Its name must match `qaryati_p5_it_<13 digits>_<8 hex>`, for example `qaryati_p5_it_1764460800000_ab12cd34`.
2. In that database, create the marker:

   ```sql
   CREATE TABLE public.qaryati_person5_test_guard (database_name text, purpose text, marker_token text);
   INSERT INTO public.qaryati_person5_test_guard VALUES ('<db name>', 'PERSON5_DISPOSABLE_INTEGRATION_TESTS_ONLY', '<64 hex token>');
   ```

3. Create `.env.test` from `.env.test.example` with:
   - the test connection variables;
   - `DB_TEST_NAME=<db name>`;
   - `PERSON5_TEST_DB_MARKER_TOKEN=<64 hex token>`;
   - `PERSON5_TEST_DB_CONFIRM=ALLOW_DESTRUCTIVE_PERSON5_TESTS:<db name>`.
4. Run:

   ```powershell
   $env:NODE_ENV = "test"
   npx sequelize-cli db:migrate --env test
   npx jest --config jest.integration.config.js --runInBand
   ```

### Performance tests

Both mandatory k6 scenarios (a read-heavy population history read and an authenticated EDITOR write flow), with reproducible fixtures and commands, are in [docs/PERFORMANCE.md](docs/PERFORMANCE.md). Measured on the integrated system:

| Scenario | Load (steady 60 s) | Average | p95 | Errors |
|---|---|---|---|---|
| Read: `GET /population/:villageId` (500 rows) | 40 req/s | 21.45 ms | 28.31 ms | 0% |
| Write: create source → create estimate → update estimate (JWT, audited) | 30 writes/s | 10.23 ms | 15.97 ms | 0% |
| Read before the documented optimization (same load) | 40 req/s | 34.84 ms | 74.04 ms | 0% |

## Project structure

```text
src/
├── app.ts / server.ts   Express app (importable by Supertest) and process lifecycle
├── config/              Validated environment, database, JWT secret
├── routes/              Endpoints and middleware chains
├── middleware/          access-policy (authN → authZ), validation, CORS, errors, rate limits
├── controllers/         HTTP in/out; trusted audit actor
├── services/            Business rules, transactions, audit
├── repositories/        Data access
├── models/              Sequelize models and associations
├── validators/          Zod request schemas (also generate OpenAPI)
├── external/            Geocoding provider abstraction, retry, timeout, throttle, cache
├── docs/                Permission matrix and OpenAPI builder
├── cli/                 Operator commands (admin bootstrap)
└── utils/               Logger, response helpers, hashing, tokens
migrations/ seeders/     Schema history and reference data
tests/                   Unit/HTTP/contract tests; tests/integration for real PostgreSQL
performance/ scripts/    k6 scenarios, fixtures, OpenAPI generation
```

Request flow: Route → access policy (authentication → role) → Zod validation → Controller → Service (transaction + audit) → Repository → Model → PostgreSQL.

## Engineering rules

- **Layering:** routes wire endpoints, controllers handle HTTP, services own rules and transactions, repositories own queries. Use the shared validation, error and response helpers.
- **Schema changes:** only through new Sequelize migrations with unique timestamps. Never `sync()`, and never rewrite an applied migration.
- **Access control:** every new route needs an entry in `src/docs/permission-matrix.ts` and, if protected, `requireEditor`, `requireAdmin` or `authorize(...)`. `tests/route-access-policy.test.js` enforces this.
- **Auditing:** every write records an audit entry inside the same transaction, through `AuditService` with `getAuthenticatedActor(req)`.
- **API changes:** run `npm run docs:openapi`. The contract tests fail if the committed spec is stale.
- **Response format:** success is `{ "success": true, "data": ..., "pagination"? }`. Errors are `{ "success": false, "error": { "code", "message", "details"? } }`. Never expose secrets or stack traces.

## Git workflow

1. Branch from the latest `dev`: `git switch dev; git pull; git switch -c feature/<topic>`.
2. Commit focused changes with their migration, tests and docs.
3. Push the feature branch and open a pull request into **`dev`**. Review it, and require the build plus unit, contract and integration tests to pass.
4. When `dev` passes the release verification, open a pull request from `dev` into **`main`**. Never commit or push directly to `main`.

Do not commit passwords, `.env` files, or build output (`dist/`, `coverage/`).
