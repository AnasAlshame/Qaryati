# Qaryati Backend

Qaryati is an API-centric platform for organizing reliable, structured information about Palestinian villages. This repository contains the TypeScript layered backend.

## Technology

- Node.js, TypeScript, and Express
- PostgreSQL and Sequelize
- Docker Compose
- Jest and Supertest

All public API routes are versioned under `/api/v1`.

## Requirements

- Node.js 22 or newer and PostgreSQL, or
- Docker with Docker Compose

## Teammate onboarding with Docker (recommended)

After cloning the repository:

```bash
cp .env.example .env
```

PowerShell equivalent:

```powershell
Copy-Item .env.example .env
```

Open `.env`, set a private local `DB_PASSWORD`, and keep `DB_NAME` and `DB_TEST_NAME` different. Then run:

```bash
docker compose up --build
```

Compose waits for PostgreSQL to become healthy, installs the exact locked dependency tree, applies all development migrations and reference seed data, and starts the API in watch mode. Verify the stack with:

```bash
docker compose ps
curl http://localhost:3000/api/v1/health
```

The API is available at `http://localhost:3000/api/v1`. Source changes are mounted into the API container and PostgreSQL data persists in the `postgres_data` volume.

## Environment setup

Copy `.env.example` to `.env` and set a local database password. Never commit `.env`.

```bash
cp .env.example .env
```

Required database variables are `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_TEST_NAME`, `DB_USER`, and `DB_PASSWORD`. `DB_SSL` should remain `false` locally. Never use the same value for `DB_NAME` and `DB_TEST_NAME`.

## Run with Docker

After preparing `.env`:

```bash
docker compose up --build
```

The API image includes development tooling such as Sequelize CLI. Migrations run automatically before the API starts.

Useful commands:

```bash
docker compose logs -f api
docker compose exec api npm run db:migrate:status
docker compose down
```

`docker compose down` preserves local database data. Do not add `--volumes` unless you intentionally want to delete it.

## Run locally

```bash
npm ci
npm run db:migrate
npm run dev
```

For local execution, PostgreSQL must already be running and the database/user in `.env` must exist. The server validates its environment and verifies the PostgreSQL connection before opening the HTTP port.

## Shared managed database (Aiven)

The team can run the API in Docker while sharing one managed PostgreSQL database. The database itself runs on Aiven, so `docker-compose.shared.yml` intentionally does not create a local PostgreSQL container.

1. Obtain the private `.env.shared` file from the project owner. Never commit or post this file in a public channel.
2. Initialize the shared database once (project owner only):

```bash
docker compose --env-file .env.shared -f docker-compose.shared.yml run --rm api npm run db:migrate
docker compose --env-file .env.shared -f docker-compose.shared.yml run --rm api npm run db:seed
```

3. Each teammate starts the API with:

```bash
docker compose --env-file .env.shared -f docker-compose.shared.yml up --build
```

Do not run integration tests against the shared database. Integration tests must continue to use the isolated test database described below.

## Available commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the TypeScript API in watch mode |
| `npm run build` | Type-check and compile `src` into `dist` |
| `npm start` | Start the compiled production API |
| `npm run start:dev` | Start TypeScript once without watch mode |
| `npm test` | Run tests once |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:coverage` | Generate coverage |
| `npm run test:village:unit` | Run only Village Core unit/API-contract tests |
| `npm run test:village:integration` | Migrate the isolated test DB and run Village integration tests |
| `npm run test:village` | Run both Village test levels |
| `npm run db:test:create` | Create the separately configured test database once |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:migrate:status` | Show applied and pending migrations |
| `npm run db:migrate:undo` | Revert the latest migration |
| `npm run db:seed` | Apply all seeders |
| `npm run db:seed:undo` | Revert all seeders |

## Village Core tests

Unit tests use mocks and never connect to PostgreSQL. Integration tests require a separate database.

1. Copy `.env.test.example` to `.env.test`.
2. Set `DB_TEST_NAME` to a database different from `DB_NAME` and provide its password.
3. Create the test database once with `npm run db:test:create`.
4. Run `npm run test:village`.

The test commands stop before migrations or cleanup if the test database name is missing or matches the development database name. Integration tests truncate only the Village Core tables in the isolated test database before each case.

When the Docker stack is running, teammates can create and test the isolated database entirely inside the API container:

```bash
docker compose exec api npm run db:test:create
docker compose exec api npm run test:village
```

Run `db:test:create` only once. If the test database already exists, skip that command. Unit tests that do not use PostgreSQL can always be run with:

```bash
docker compose exec api npm test
```

## Health endpoint

`GET /api/v1/health` verifies that both the HTTP application and PostgreSQL connection are available.

Example response:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "database": "connected",
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
}
```

## Architecture

The backend uses Layered Architecture across the whole application. Files are grouped by technical responsibility:

```text
src/
├── config/
├── interfaces/
├── middleware/
├── models/
├── repositories/
├── services/
├── controllers/
├── routes/
├── validators/
├── errors/
├── utils/
├── app.ts
└── server.ts
```

`src/app.ts` builds and exports the Express application. `src/server.ts` owns database startup, the listening socket, and graceful shutdown. Tests import `app.ts`, so they never start a real server.

Database schema changes must use migrations. Do not use Sequelize `sync()` and do not edit another module's tables without coordinating with its owner.

Every business request follows this dependency direction:

```text
Routes -> Controller -> Service -> Repository -> Sequelize Model / PostgreSQL
```

Controllers return successful responses through the shared `sendSuccess` helper. Services throw shared application errors with stable codes, and the global error handler serializes them consistently. Routes never call Sequelize models directly.

## Adding request validation

Create a Zod schema with `body`, `params`, and `query` keys under `src/validators`, then apply the shared `validateRequest(schema)` middleware before the controller. Validated values are available as `req.validated`.

## Team workflow

1. Create a focused feature branch.
2. Put each change in its matching layer and use clear feature-based filenames, such as `population.service.ts` and `population.routes.ts`.
3. Include migrations and tests with schema or behavior changes.
4. Open a pull request; do not commit secrets or local `.env` files.
