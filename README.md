# Qaryati Backend

API-centric backend for structured information about Palestinian villages.

## Stack

- Node.js 22, TypeScript (strict), Express 5
- PostgreSQL 16 and Sequelize 6
- Docker Compose for local development
- Zod validation, Jest and Supertest
- All API endpoints under `/api/v1`

A frontend and a hosted database are not required to run the development environment.

## Quick start (Windows / VS Code)

1. Install Docker Desktop and start its engine.
2. Clone the repository and open it in VS Code.
3. Create `.env` from `.env.example` (PowerShell: `Copy-Item .env.example .env`).
4. Set a private, non-empty `DB_PASSWORD` in `.env`. Keep `DB_NAME` and `DB_TEST_NAME` different.
5. Start the local API and PostgreSQL:

```bash
docker compose up --build
```

Verify:

```bash
docker compose ps
curl http://localhost:3000/api/v1/health
```

Docker Compose starts PostgreSQL, waits for readiness, applies pending migrations and seed data, and starts the API in watch mode. The API is at `http://localhost:3000/api/v1`. The database is available at `localhost:5432` by default for tools such as the PostgreSQL extension in VS Code. Both exposed ports are bound to the local machine.

Stop the stack using `docker compose down`. **Do not** use `--volumes` unless you intend to delete your local database data.

## Environment and secrets

- `.env.example`: safe template committed to Git.
- `.env`: local development credentials; never commit.
- `.env.test.example`: safe test environment template.
- `.env.test`: local, isolated test configuration; never commit.

Each developer has their own PostgreSQL data inside a Docker volume. Git shares the **schema migrations and seed data**, not individual developers' database rows. Do not hard-code passwords, tokens, or other secrets.

## Layered architecture

```text
src/
  app.ts                     # Express initialization; importable by tests
  server.ts                  # Database startup, HTTP listener, shutdown
  config/                    # Environment and Sequelize connection
  routes/                    # URL + middleware registration
  controllers/               # HTTP input and response handling
  services/                  # Domain/business rules and transactions
  repositories/              # Sequelize and SQL queries
  models/                    # Sequelize models and associations
  validators/                # Zod request schemas
  middleware/                # Reusable Express middleware
  errors/                    # Shared application errors
  interfaces/                # Shared types
  utils/                     # Small reusable helpers
```

Dependency direction: **Route → Controller → Service → Repository → Model / PostgreSQL**.

- Never run Sequelize queries from a controller or route.
- Put business rules and transaction decisions in services.
- Validate requests through `validateRequest(schema)` before controllers.
- Reuse shared errors and `sendSuccess()` for consistent responses.
- Keep `app.ts` free of `listen()` so Supertest can import it.
- Manage database schema using versioned migrations, **not** `sequelize.sync()`.
- Name files by feature inside their layer (e.g. `facility.service.ts`, `facility.model.ts`).

## Adding a feature

For a feature such as Facilities, add only what the feature needs:

1. Define the Sequelize model and its migration; register associations in `src/models/index.ts`.
2. Implement database operations in `src/repositories/facility.repository.ts`.
3. Implement business rules in `src/services/facility.service.ts`.
4. Add request validation in `src/validators/facility.validator.ts`.
5. Add a thin controller and routes; register the routes in `src/routes/index.ts`.
6. Add focused unit and integration tests; document new endpoints.

One feature may have several tables. Coordinate changes to other members' tables and shared contracts.

## API conventions

All endpoints are versioned under `/api/v1`. Use resource-based paths, appropriate methods and status codes, validation, and pagination where relevant.

Success responses use `{ "success": true, "data": ... }` (with optional pagination or metadata). Errors use `{ "success": false, "error": { "code": "...", "message": "..." } }`. Do not expose internal stack traces.

## Tests and database commands

After `docker compose up --build`:

```bash
docker compose exec api npm run build
docker compose exec api npm test
docker compose exec api npm run db:migrate:status
```

For integration tests, first copy `.env.test.example` to `.env.test` and ensure `DB_TEST_NAME` names a separate database; never run integration tests against shared or production data.

```bash
docker compose exec api npm run db:test:create
docker compose exec api npm run test:village
```

Run `db:test:create` only if the test database does not already exist. The Village integration tests clear Village Core tables in the **isolated test database**. Never run them against normal development data.

## Team Git workflow

Every developer starts from the current `main`, creates a feature branch, commits focused changes, and opens a Pull Request into `main`. Review and test before merging. Pull the updated `main` before starting a new feature.

The team must also deliver API documentation, architecture and ER diagrams, at least three architecture decision records (ADRs), security documentation, and measured k6 load-testing results for the course submission. Keep these deliverables concise and grounded in the implemented system.
