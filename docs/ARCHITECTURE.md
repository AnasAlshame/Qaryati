# Qaryati Architecture

This document describes the integrated system as implemented on the `dev` branch: all five team modules, shared security, audit and documentation infrastructure.

## 1. System context

```mermaid
flowchart LR
  client["API clients<br/>(web/mobile, curl, k6)"] -->|HTTPS JSON, Bearer JWT| api
  subgraph docker["Docker Compose"]
    api["Qaryati API<br/>Node.js 22 · Express 5 · TypeScript"] -->|Sequelize 6 / pg| db[("PostgreSQL 16")]
  end
  api -->|HTTPS, 1 req/s, cached| osm["Nominatim geocoder<br/>(OpenStreetMap)"]
```

## 2. Layered architecture

Every module follows the same layers. Dependencies point downwards only. Controllers never touch models, and repositories never contain business rules.

```mermaid
flowchart TB
  R["routes/*.routes.ts<br/>URL + middleware chain"] --> P["middleware/access-policy.ts<br/>requireAuthentication → requireRole"]
  P --> V["middleware/validate-request.ts<br/>Zod schemas (validators/)"]
  V --> C["controllers/<br/>HTTP in/out, trusted actor"]
  C --> S["services/<br/>business rules, transactions, audit"]
  S --> Rp["repositories/<br/>queries (Sequelize + selected raw SQL)"]
  Rp --> M["models/<br/>Sequelize models + associations"]
  M --> DB[("PostgreSQL<br/>constraints, triggers")]
  S --> A["services/audit.service.ts<br/>(same transaction)"]
  S --> X["external/<br/>Geocoder: provider interface, retry,<br/>timeout, throttle, cache"]
```

| Layer | Responsibility | Notes |
|---|---|---|
| Routes | Endpoint + ordered middleware | Protected routes always start with an `access-policy` chain (checked by `tests/route-access-policy.test.js`). |
| Validators | Zod request schemas (`body`, `params`, `query`) | Strict objects reject unknown fields. The same schemas generate the OpenAPI document. |
| Controllers | Map HTTP to service calls | They take the audit actor only from `req.authenticatedUser`. |
| Services | Rules, invariants, transactions, audit | Receive repositories, audit service and database through constructor injection, so they can be unit tested. |
| Repositories | Data access | Sequelize queries; parameterized raw SQL where it is clearer or faster: the correlated multilingual sort subquery (`VillageRepository.findPage`) and the cascade count for audited deletions (`VillageRepository.countDependents`). |
| Models | Table mapping and associations | Registered once in `models/index.ts`. The schema is changed only through migrations. |
| External | Third-party providers behind interfaces | `GeocodingProvider` interface, Nominatim implementation, resilience wrappers. |

## 3. Modules and boundaries

| Module (owner) | Tables | Endpoints (prefix `/api/v1`) |
|---|---|---|
| Project setup + Village Core (Person 1) | `governorates`, `villages`, `village_names` | `/villages`, `/villages/:id/names`, `/health` |
| Administrative structure (integration) | `local_authorities` | `/governorates`, `/local-authorities` |
| Geography + External API (Person 2) | `geographies`, `nearby_places` | `/geography/:villageId[/suggestions]`, `/nearby-places` |
| Population + Sources + Performance (Person 3) | `sources`, `population_records` | `/sources`, `/population` |
| History, Heritage, Landmarks + Audit (Person 4) | `historical_overviews`, `historical_events`, `heritage_items`, `landmarks`, `audit_logs` | `/history`, `/heritage`, `/landmarks`, `/audit-logs` |
| Agriculture, Economy, Facilities + Security (Person 5) | `agricultural_products`, `economic_activities`, `facilities`, `roles`, `users` | `/villages/:villageId/agricultural-products`, `/economy`, `/facilities`, `/auth`, `/users` |

Modules share only the village (by foreign key) and the cross-cutting services: authentication, access policy, audit, logging and error handling. A module never calls another module's repository, with one exception: services that validate references receive the other repository through constructor injection as a narrow `Pick<...>` interface (e.g. population → village/source existence).

## 4. Database (ERD)

```mermaid
erDiagram
  governorates ||--o{ villages : "has (RESTRICT)"
  governorates ||--o{ local_authorities : "has (RESTRICT)"
  local_authorities |o--o{ villages : "governs (SET NULL, same governorate)"
  villages ||--o{ village_names : "named (CASCADE)"
  villages ||--o| geographies : "located (CASCADE)"
  villages ||--o{ nearby_places : "near (CASCADE)"
  villages |o--o{ nearby_places : "related village (SET NULL)"
  villages ||--o{ population_records : "counted (CASCADE)"
  sources ||--o{ population_records : "cites (RESTRICT)"
  villages ||--o{ historical_overviews : "revisions (CASCADE)"
  villages ||--o{ historical_events : "timeline (CASCADE)"
  villages ||--o{ heritage_items : "heritage (CASCADE)"
  villages ||--o{ landmarks : "landmarks (CASCADE)"
  villages ||--o{ agricultural_products : "produces (CASCADE)"
  villages ||--o{ economic_activities : "economy (CASCADE)"
  villages ||--o{ facilities : "facilities (CASCADE)"
  roles ||--o{ users : "assigned (RESTRICT)"

  governorates { uuid id PK
    varchar name_ar UK
    varchar name_en UK }
  local_authorities { uuid id PK
    uuid governorate_id FK
    varchar name_ar
    varchar name_en
    varchar authority_type }
  villages { uuid id PK
    uuid governorate_id FK
    uuid local_authority_id FK
    text name_origin }
  village_names { uuid id PK
    uuid village_id FK
    varchar name
    varchar language
    enum type }
  geographies { uuid id PK
    uuid village_id FK "unique"
    float latitude
    float longitude
    float elevation_meters
    float area_km2
    enum coordinates_source }
  nearby_places { uuid id PK
    uuid village_id FK
    uuid related_village_id FK
    varchar name
    enum type
    float distance_km
    enum source }
  sources { uuid id PK
    varchar title
    text url
    text reference }
  population_records { uuid id PK
    uuid village_id FK
    uuid source_id FK
    int year
    int population }
  historical_overviews { uuid id PK
    uuid village_id FK
    int revision
    text summary
    jsonb sources }
  historical_events { uuid id PK
    uuid village_id FK
    varchar title
    int start_year
    smallint start_month
    int end_year
    enum certainty
    jsonb sources }
  heritage_items { uuid id PK
    uuid village_id FK
    enum category
    varchar name
    jsonb sources }
  landmarks { uuid id PK
    uuid village_id FK
    enum type
    varchar name
    numeric latitude
    numeric longitude
    jsonb sources }
  agricultural_products { uuid id PK
    uuid village_id FK
    varchar name_ar
    varchar name_en }
  economic_activities { uuid id PK
    uuid village_id FK
    varchar name_ar
    varchar sector }
  facilities { uuid id PK
    uuid village_id FK
    varchar name_ar
    varchar category }
  roles { uuid id PK
    varchar code UK }
  users { uuid id PK
    varchar email UK
    varchar password_hash
    uuid role_id FK
    boolean is_active }
  audit_logs { uuid id PK
    varchar actor_id
    varchar actor_role
    enum action
    varchar entity_type
    varchar entity_id
    uuid village_id "no FK: outlives the village"
    jsonb changes }
```

### Integrity rules enforced by PostgreSQL

| Rule | Mechanism |
|---|---|
| One current Arabic/English name per village; names unique per village, language and type (case-insensitive) | Partial and expression unique indexes on `village_names` |
| A village's local authority is in the same governorate | Composite FK `(local_authority_id, governorate_id) → local_authorities(id, governorate_id)`, `ON DELETE SET NULL (local_authority_id)` |
| One population estimate per village, year and source; conflicting sources kept side by side | Unique `(village_id, year, source_id)` |
| No duplicate citations (normalized title/url/reference) | Unique expression index `sources_citation_unique` |
| Valid coordinates, elevation, area, distances, partial dates, enums | `CHECK` constraints |
| Audit history cannot be altered | `BEFORE UPDATE OR DELETE` trigger on `audit_logs` |

Migrations are timestamped and reversible (all 24 roll back and re-apply on a fresh database). Several pairs from parallel branches share a timestamp prefix. They are ordered by full file name, and none depends on another with the same prefix, so they were left unrenamed: renaming would break databases that already applied them. New migrations use unique timestamps.

### Provenance and incomplete or conflicting data

The full policy, with evidence per rule, is in [DATA_GOVERNANCE.md](DATA_GOVERNANCE.md).

- **Population:** each estimate references a normalized `sources` row. Different sources may disagree for the same year, and both values are stored.
- **History, heritage, landmarks:** structured JSON source references (title, author, year, URL, pages). Partial dates (year only, or year and month), an `isApproximate` flag and `certainty` (CONFIRMED, PROBABLE, DISPUTED) represent uncertain history. Overview edits create revisions with optimistic concurrency.
- **Geography:** `coordinatesSource` records whether coordinates were entered manually (the only value the API writes) or would come from a provider. Geocoder results are never saved automatically ([ADR](adr/geocoding-suggestions-not-auto-saved.md)).
- **Every write:** an audit entry records who changed what and when (see §6).

## 5. Request lifecycle and cross-cutting concerns

1. `helmet` sets security headers. HSTS is on in production only.
2. The request logger emits structured JSON with a correlation ID (`x-request-id`, bounded and sanitized) and redacts secrets in URLs, user agents and errors.
3. CORS uses an exact-origin allowlist (`CORS_ALLOWED_ORIGINS`) and allows no origins by default.
4. The JSON body parser has a 1 MB limit. Malformed JSON returns `400 INVALID_JSON`.
5. Protected routes run `requireAuthentication`: it verifies the HS256 JWT, then reloads the user and role from the database. Then `requireRole` runs (see [SECURITY_ACCESS_CONTROL.md](SECURITY_ACCESS_CONTROL.md)).
6. Zod validation yields `400 VALIDATION_ERROR` with per-field details.
7. The controller calls the service, which opens a transaction. Writes that check invariants use `SERIALIZABLE` or row locks. The service then calls the repository, records the audit entry and commits.
8. Errors are normalized: `AppError` uses its own status, unique violations return 409 `DUPLICATE_RESOURCE`, FK violations 409 `REFERENCE_CONFLICT`, serialization failures 409 `TRANSACTION_CONFLICT`, and everything else 500 with a generic message. Stack traces are logged server-side only.

## 6. Audit trail

`AuditService.record(entry, transaction)` requires the caller's transaction, so a change and its audit entry commit or roll back together. If audit storage fails, the business change is rolled back (integration-tested per module).

| Field | Content |
|---|---|
| `actor_id`, `actor_role` | The authenticated user from the verified JWT, or `system:bootstrap-admin` for the operator CLI |
| `action`, `entity_type`, `entity_id`, `village_id` | What was changed, and which village it belongs to |
| `changes` | `CREATE`: `{before: null, after}`. `UPDATE`: only the changed fields. `DELETE`: `{before, after: null}`. A village `DELETE` also records `before.cascaded`: the number of rows removed by `ON DELETE CASCADE` in each child table, counted in the same transaction with one parameterized raw SQL query (`VillageRepository.countDependents`). Credential-like keys are redacted. |
| `created_at` | Server timestamp |

**Covered writes:** villages, village names, local authorities, geography, nearby places, sources, population records, historical overviews and events, heritage items, landmarks, agricultural products, economic activities, facilities, user role and status changes, and admin bootstrap.

**Read access:** `GET /api/v1/audit-logs`, ADMIN only. No API can create, change or delete entries, and the database trigger blocks UPDATE and DELETE. See [ADR](adr/transactional-append-only-audit.md).

## 7. External API integration

`GET /geography/:villageId/suggestions` queries Nominatim through the `GeocodingProvider` interface ([ADR](adr/geocoding-provider-abstraction.md)):

| Concern | Implementation |
|---|---|
| Timeout | `AbortController`, `GEOCODER_TIMEOUT_MS` (default 5 s) → `504` |
| Retry | Up to `GEOCODER_MAX_RETRIES` retries for timeouts, network errors and 5xx, with backoff. Never for 4xx. |
| Throttling | `RequestThrottle` serializes calls at ≥ 1 s intervals (provider usage policy) |
| Caching | In-memory LRU with TTL (`GEOCODER_CACHE_TTL_SECONDS`, `GEOCODER_CACHE_MAX_ENTRIES`). Callers get copies. |
| Validation | Provider responses are parsed with Zod. Invalid payloads become `ExternalServiceInvalidResponseError`. |
| Failures | Mapped to `502`/`503`/`504` structured errors; logged through the shared logger without payloads |
| Replaceability | A new provider implements `GeocodingProvider`; the service depends only on the `Geocoder` interface |

## 8. Technology choices

| Choice | Why | Trade-off |
|---|---|---|
| TypeScript (strict) + Express 5 | Explicit layering, typed contracts, native async error propagation in Express 5 | More boilerplate than a full framework |
| PostgreSQL 16 | Relational integrity for a knowledge base (FKs, CHECKs, partial and expression indexes, triggers, column-list `SET NULL`) | Needs operational care (backups, migrations) |
| Sequelize 6 + migrations | Required ORM; explicit, reversible schema history; raw SQL where clearer | ORM overhead on large reads, mitigated with `raw` reads (see [PERFORMANCE.md](PERFORMANCE.md)) |
| Zod 4 | One schema for validation, typing and OpenAPI generation | Refinements (e.g. "at least one field") need manual OpenAPI hints |
| JWT (HS256) + DB-backed roles | Stateless verification with immediate revocation of role or active status through a per-request lookup | One indexed primary-key query per authenticated request |
| Jest + Supertest + real PostgreSQL | Unit tests with constructor-injected doubles; integration tests on the real database | Integration tests need Docker |
| Docker Compose | Identical local stack for all five developers | Docker Desktop required |
| k6 | Scriptable, reproducible load tests with thresholds | Not a production-capacity test on shared hardware |

ADRs: [ADR.md](ADR.md) (layering, PostgreSQL/Sequelize/migrations, name normalization) and [adr/](adr/) (geocoding abstraction, resilience, suggestions not auto-saved, central access policy, transactional append-only audit, local-authority composite key, generated OpenAPI).

## 9. Deployment

- **Development:** `docker compose up --build` starts the API and PostgreSQL, runs migrations and seeders, and starts the server with live reload.
- **Production image:** the `production` target of the multi-stage `Dockerfile` runs as a non-root user with compiled JavaScript and production dependencies only (`node dist/server.js`). `sequelize-cli` is a development dependency, so migrations are run as a release step from the development target or CI (`npm run db:migrate`) before the new image starts.
- **First administrator:** `npm run admin:bootstrap` (compiled) or `npm run admin:bootstrap:dev`, with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` set for that one command.
- **Configuration:** the environment is validated at startup. Invalid DB, JWT, CORS or geocoder settings stop the process with a clear message.
