# Qaryati Backend

Backend REST API for organizing structured information about Palestinian villages.

## Technology

- **Runtime:** Node.js 22, TypeScript (strict), Express 5
- **Database:** PostgreSQL 16, Sequelize 6
- **Development:** Docker Compose, VS Code
- **Validation and testing:** Zod, Jest, Supertest

No hosted database or frontend is required for local development.

## Quick Start

**Requirements:** Git, Docker Desktop (running), and VS Code.

1. Clone the repository and open it in VS Code.
2. Copy `.env.example` to `.env` (Windows PowerShell: `Copy-Item .env.example .env`).
3. Set a non-empty local `DB_PASSWORD` in `.env`.
4. Run:

```bash
docker compose up --build
```

Docker Compose starts the API and PostgreSQL, applies migrations and seed data, then enables live code reload.

- API: `http://localhost:3000/api/v1`
- Health check: `http://localhost:3000/api/v1/health`
- PostgreSQL for the VS Code PostgreSQL extension: `127.0.0.1:5432` (or `localhost:5432` if supported) (use `DB_NAME`, `DB_USER`, and `DB_PASSWORD` from your own `.env`).

Stop with `docker compose down`. **Do not use `--volumes`** unless you intentionally want to erase your local database.

## Layered Architecture

```text
src/
├── app.ts             # Express app and shared middleware
├── server.ts          # Startup and graceful shutdown
├── config/            # Environment and database connection
├── routes/            # Endpoints and middleware wiring
├── controllers/       # HTTP input/output
├── services/          # Business rules and transactions
├── repositories/      # Database access and queries
├── models/            # Sequelize models and associations
├── validators/        # Zod schemas
├── middleware/        # Shared Express middleware
├── errors/            # Application errors
├── interfaces/        # Shared TypeScript types
└── utils/             # Reusable helpers
```

**Request flow:** Route → Validation → Controller → Service → Repository → Model → PostgreSQL

Rules:
- Routes define endpoints; controllers handle HTTP; services own business logic; repositories own database queries.
- Use shared validation, error handling, and response helpers. Keep responsibilities separate and testable.
- Changes to database structure require **Sequelize migrations**, never `sequelize.sync()` or manual schema edits.
- Keep `app.ts` independent of the HTTP listener so Supertest can import it.
- Name files by feature within each layer: `facility.service.ts`, `facility.repository.ts`, etc.

## Adding a Feature

Each teammate adds the files their assigned feature needs, following the same sequence:

1. **Model + migration:** Define the table, constraints, and relationships; register the model in `src/models/index.ts`.
2. **Repository:** Implement Sequelize queries (or justified raw SQL).
3. **Service:** Implement business rules and transaction boundaries.
4. **Validator:** Define Zod input schemas.
5. **Controller + routes:** Handle HTTP and register routes in `src/routes/index.ts`.
6. **Tests + API documentation:** Cover success, errors, and relevant integration behavior.

Coordinate any changes to another teammate's tables or shared contracts before editing them.

## API Standards

- Base path: `/api/v1`
- Use resource-oriented URLs, appropriate HTTP methods/status codes, and pagination/filtering where relevant.
- Successful responses: `{ "success": true, "data": ... }` (optional pagination/metadata).
- Error responses: `{ "success": false, "error": { "code": "...", "message": "..." } }`.
- Validate request data and never expose secrets or internal stack traces.

## Database and Testing

Each developer runs an **independent local PostgreSQL database** in Docker. Git shares migrations and seeders, **not** local rows. Never commit real `.env` or `.env.test` files.

Use `.env.test.example` to create `.env.test`; set the local database password there when testing outside Docker. `DB_TEST_NAME` must differ from `DB_NAME`. Inside Docker, Compose supplies the `db` hostname and local database credentials; when running Node.js on the host, `.env` and `.env.test` use `localhost`. Integration tests must use the isolated test database only.

```bash
docker compose exec api npm run build
docker compose exec api npm test
docker compose exec api npm run db:migrate:status
```

For Village Core integration tests, after configuring `.env.test`:

```bash
docker compose exec api npm run db:test:create  # only once, if the test DB does not exist
docker compose exec api npm run test:village
```

The integration suite clears Village Core tables in the test database. **Never point tests at development or shared data.**

## Git Workflow

1. Update your local `main`; create a feature branch from it.
2. Implement your assigned feature with its migration and tests.
3. Commit focused changes and push **only to your branch**.
4. Open a Pull Request to `main`; review and test before merging.

Do not commit passwords, local environment files, or generated build artifacts.

## Course Deliverables

Besides the implementation, the team must provide API documentation, an architecture diagram, a database ERD, at least **three ADRs**, security and configuration decisions, and k6 (or approved equivalent) performance measurements with before/after analysis. Document actual engineering decisions and results rather than placeholder claims.
---

## Geography & External API (Person 2)

### Data Model & Database Decisions
- **Geography**: Stores the coordinates, location description, elevation, area, and the source of coordinates (`MANUAL` or `GEOCODING_PROVIDER`). It has a 1-to-1 relationship with `Village`.
- **NearbyPlace**: Represents cities, other villages, or landmarks near the main village. It can optionally link to another `Village` in the system via `relatedVillageId`.
- **Constraints**: We used `DOUBLE PRECISION` instead of `DECIMAL` for coordinates to prevent Sequelize from returning strings and breaking TypeScript types.
- **Data Integrity**: Added PostgreSQL `CHECK` constraints for valid Latitude (-90 to 90) and Longitude (-180 to 180).

### Endpoints
- `GET /api/v1/geography/:villageId`: Retrieves the geographic data for a specific village.
- `PUT /api/v1/geography/:villageId`: Upserts geographic data manually. Sets the `coordinatesSource` to `MANUAL`.
- `POST /api/v1/geography/:villageId/geocode`: Triggers the External API (Nominatim) to fetch the coordinates of the village and saves them. Sets the `coordinatesSource` to `GEOCODING_PROVIDER`.
- `GET /api/v1/nearby-places/:villageId`: Lists nearby places for a specific village.
- `POST /api/v1/nearby-places/:villageId`: Creates a new nearby place.
- `PATCH /api/v1/nearby-places/:villageId/:placeId`: Updates a nearby place.
- `DELETE /api/v1/nearby-places/:villageId/:placeId`: Deletes a nearby place.

### External API Integration Architecture
We integrated **OpenStreetMap Nominatim** as our geocoding provider. The integration follows the **Adapter/Provider pattern**:
1. **Abstraction**: The application depends on a `GeocodingProvider` interface, not on Nominatim directly. This allows us to swap the provider (e.g., Google Maps) with minimal impact.
2. **Resilience (Timeout & Retry)**: 
   - Requests are aborted using `AbortController` if they exceed `GEOCODER_TIMEOUT_MS`.
   - Transient errors (HTTP 5xx, 429) and network timeouts are retried with an exponential backoff strategy (`GEOCODER_MAX_RETRIES`).
3. **Rate Limiting (Throttle)**: A custom `RequestThrottle` ensures we do not exceed Nominatim's policy of **1 request per second**.
4. **Caching**: An in-memory `GeocodingCache` stores successful results for a configurable TTL (`GEOCODER_CACHE_TTL_SECONDS`). This prevents redundant external calls and improves response time for repeated requests.
5. **Error Handling**: The `ExternalServiceError` hierarchy maps external failures (Timeout, Unavailable, Rejected, RateLimited) to appropriate HTTP statuses.

### Provenance Rule (No Silent Overwrites)
- If coordinates were added manually (`MANUAL`), the automatic geocoding process (`/geocode`) will **not** overwrite them silently. Manual data takes precedence. 
- If a user explicitly triggers the `/geocode` endpoint, the system updates the source to `GEOCODING_PROVIDER` and replaces the manual data, but this requires an explicit user action.