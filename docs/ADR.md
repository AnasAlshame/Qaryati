# Architecture Decision Records (ADRs)
## Platform: Qaryati Palestinian Villages Knowledge Platform
**Course:** Advanced Software Engineering — Fall 2026 (Dr. Amjad AbuHassan)  
**Author / Contributor:** Person 1 (Project Setup + Village Core)

---

## ADR-001: Adoption of Layered Clean Architecture

### Status
Accepted

### Context
Qaryati is an API-centric knowledge platform developed collaboratively by a team of five engineers. The application requires clear boundaries between routing, input validation, business rules, data mapping, and persistence to ensure independent testability, high maintainability, and conflict-free collaboration.

### Decision
We adopted a strict **Layered Architecture**:
`Routes` ──► `Validators (Zod)` ──► `Controllers` ──► `Services (Business Logic)` ──► `Repositories (Data Access)` ──► `Sequelize Models` ──► `PostgreSQL 16`

1. **Routes & Validators:** Validate HTTP queries, route parameters, and payload schemas using Zod. Prevent invalid inputs from reaching business logic.
2. **Controllers:** Extract validated parameters, invoke application services, and serialize standard JSON responses.
3. **Services:** Enforce business integrity (uniqueness checks, cross-field validations, and transaction boundaries).
4. **Repositories:** Encapsulate Sequelize ORM queries and SQL access patterns.

### Alternatives Considered
- *Active Record Pattern directly in Controllers:* Simpler initially, but tightly couples HTTP delivery to database queries, making unit testing impossible without an active database.
- *Hexagonal / Clean Architecture with full DDD Aggregates:* Over-abstracted for a 5-person university engineering project; introduces excessive boilerplate.

### Consequences & Trade-offs
- **Positive:** High cohesion and loose coupling. Individual layers are completely unit-testable with mocks. Teammates (Persons 2–5) can add their domains into predictable directories without merge friction.
- **Negative:** Requires creating DTOs, repository methods, and service wrappers for every domain entity.

---

## ADR-002: Relational Modeling with PostgreSQL, Sequelize ORM, and Explicit Migrations

### Status
Accepted

### Context
Palestinian village data requires relational integrity (villages belong to governorates; names, landmarks, population, and geography relate to villages). The professor's specification strictly mandates a relational database with ORM usage while demonstrating appropriate native/raw SQL patterns. Production schema changes must be deterministic and auditable.

### Decision
We selected **PostgreSQL 16** managed via **Sequelize ORM** with **Sequelize CLI Migrations**:
1. All database mutations (tables, columns, indexes, constraints) are committed strictly through immutable, timestamped migration scripts in `/migrations`.
2. `sequelize.sync()` is forbidden in all environments.
3. Database constraints serve as the final guarantee of integrity:
   - Foreign keys with `ON DELETE RESTRICT` for administrative hierarchies (`governorates -> villages`) and `ON DELETE CASCADE` for owned entities (`villages -> village_names`).
   - Case-insensitive unique indexes using PostgreSQL expressions: `LOWER("name")` per type and language.
   - Database `CHECK` constraints ensuring non-blank names and valid BCP 47 language codes.
4. Raw SQL queries and literals are selectively leveraged where performance and atomicity benefit (e.g., correlated subqueries for dynamic sorting, database-level escaping, and truncate operations).

### Alternatives Considered
- *Document Stores (MongoDB):* Rejected because village relationships (population history, geography, economy, facilities) are inherently relational and require referential constraints.
- *Prisma ORM:* Modern DX, but Sequelize provides flexible raw transaction isolation level control (`SERIALIZABLE`) and established CLI tooling compatible with standard Node/Docker environments.

### Consequences & Trade-offs
- **Positive:** Guaranteed relational integrity, safe forward migrations, reproducible CI/CD environments, and prevention of orphaned records.
- **Negative:** Requires migration files for every schema alteration.

---

## ADR-003: Multi-Row Village Name Normalization (Identity vs. Multilingual Names)

### Status
Accepted

### Context
Palestinian villages possess rich historical identities. Over centuries, a single village may have an Arabic name, an English name, former names, transliterations, and historical/crusader/biblical/roman designations (e.g., Sepphoris / Diocaesarea for Saffuriya). Storing these in free-form text columns leads to poor querying, inability to filter by name type, and lost metadata.

### Decision
We separated village core identity from names into two tables: `villages` and `village_names`.
1. The `villages` table retains identity, administrative affiliation (`governorate_id`), and documentation of `name_origin`.
2. The `village_names` table normalizes every name into an independent record with:
   - `name`: string representation.
   - `language`: standard language tag (`ar`, `en`).
   - `type`: ENUM (`CURRENT`, `ALTERNATIVE`, `HISTORICAL`, `TRANSLITERATION`, `FORMER`).
3. Core Village CRUD manages `CURRENT` Arabic and English names automatically.
4. Dedicated endpoints (`/api/v1/villages/:id/names`) allow authorized management of secondary historical and alternative names.
5. Search endpoints join `village_names` to match queries across all historical and transliterated variants simultaneously with case-insensitive `ILIKE` and escaped wildcard handling.

### Alternatives Considered
- *Single table with dedicated columns (`name_ar`, `name_en`, `historical_name`):* Rigid; fails when a village has multiple historical names or several alternative spellings.
- *PostgreSQL JSONB column for names:* Flexible, but weakens relational constraints, complicates indexing, and hinders strict foreign-key integrity.

### Consequences & Trade-offs
- **Positive:** Unbounded name history, full multilingual support, powerful cross-name searching, and strict constraints (only one `CURRENT` name per language per village).
- **Negative:** Requires table joins (`LEFT OUTER JOIN` / subqueries) when listing villages, which we optimized with targeted composite indexes.
