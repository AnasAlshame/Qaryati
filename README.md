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

## Module Documentation

- History, heritage, landmarks, and the shared audit trail: [docs/history-heritage-landmarks.md](docs/history-heritage-landmarks.md). To record your own module's changes, see its "How teammates record their own changes" section.
- Authentication, roles, the permission matrix, CORS and token policy: [docs/SECURITY_ACCESS_CONTROL.md](docs/SECURITY_ACCESS_CONTROL.md). Every new route must be added to that matrix (enforced by `tests/route-access-policy.test.js`).

## Git Workflow

1. Update your local `main`; create a feature branch from it.
2. Implement your assigned feature with its migration and tests.
3. Commit focused changes and push **only to your branch**.
4. Open a Pull Request to `main`; review and test before merging.

Do not commit passwords, local environment files, or generated build artifacts.

## Course Deliverables

Besides the implementation, the team must provide API documentation, an architecture diagram, a database ERD, at least **three ADRs**, security and configuration decisions, and k6 (or approved equivalent) performance measurements with before/after analysis. Document actual engineering decisions and results rather than placeholder claims.
See [docs/geography-external-api.md](docs/geography-external-api.md) for Geography, Nearby Places and the External API.