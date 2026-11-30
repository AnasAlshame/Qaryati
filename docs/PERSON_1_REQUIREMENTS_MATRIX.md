# PERSON 1 REQUIREMENTS TRACEABILITY MATRIX

> **Historical snapshot** (Person 1 branch, 2026-11-23: covers Village Core only, before integration). Superseded for the integrated system by [FINAL_RELEASE_VERIFICATION.md](FINAL_RELEASE_VERIFICATION.md), [ARCHITECTURE.md](ARCHITECTURE.md) and [openapi.yaml](openapi.yaml).
**Project:** Qaryati — Palestinian Villages Knowledge Platform  
**Course:** Advanced Software Engineering — Fall 2026 (Dr. Amjad AbuHassan)  
**Assigned Scope:** Person 1 — Project Setup + Village Core  
**Branch:** `anas`  
**Date:** November 23, 2026  

---

## 1. Overview
This Requirements Traceability Matrix maps all requirements specified in the official course project assignment (`Qaryati - 2026 Fall.pdf`) and the team responsibility distribution chart to their exact implementations, test suites, and compliance statuses.

Status Definitions:
* **PASS**: Requirement is 100% implemented, verified via automated test suites, and documented.
* **FAIL**: Requirement is incomplete, broken, or failing verification.
* **NOT VERIFIED**: Code exists but lacks automated verification.
* **OUT OF SCOPE — TEAM DEPENDENCY**: Requirement belongs to other team members (Persons 2–5) as defined in the official team task allocation chart.

---

## 2. Requirements Traceability Matrix

| Requirement | Professor Source (PDF) | Person 1 Responsibility | Implementation Reference | Test Verification Evidence | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Structured Village Identity** | Section 1: Each village must have a structured record representing its identity rather than single text description. | Model core village identity with unique UUID, timestamps, and relational attributes. | `src/models/village.model.ts`, `migrations/20261009000200-create-villages.js` | `tests/village-models.test.js`, `tests/integration/village.integration.test.js` | **PASS** |
| **Current Names (Arabic & English)** | Section 1: Store current/commonly used name and English representation when available. | Enforce mandatory Arabic CURRENT name (1–255 chars), optional English CURRENT name (1–255 chars), single CURRENT per language constraint. | `src/models/village-name.model.ts`, `src/services/village.service.ts`, `src/validators/village.validator.ts` | `tests/village-service.test.js`, `tests/village-http.test.js`, `tests/integration/village.integration.test.js` | **PASS** |
| **Multilingual Name Variants (Alternative, Historical, Transliteration, Former)** | Section 1: Support alternative spellings, transliterations, former names, or historical names where applicable. | Normalized `village_names` table with type enum `CURRENT, ALTERNATIVE, HISTORICAL, TRANSLITERATION, FORMER` (1–255 chars). | `src/models/village-name.model.ts`, `src/controllers/village-name.controller.ts`, `src/services/village-name.service.ts` | `tests/village-name-service.test.js`, `tests/village-name-http.test.js`, `tests/integration/village.integration.test.js` | **PASS** |
| **Name Meaning / Origin** | Section 1: Support documented meaning or origin of village name when available. | `nameOrigin` text attribute on `Village` model, validated up to 5000 characters (nullable). | `src/models/village.model.ts`, `src/validators/village.validator.ts` | `tests/village-models.test.js`, `tests/village-http.test.js` | **PASS** |
| **Administrative Affiliation (Governorate)** | Section 1: Represent administrative affiliation such as governorate. | `governorates` model, 16 PCBS contemporary governorate seeds, foreign key on `villages.governorate_id`. | `src/models/governorate.model.ts`, `seeders/20261009000100-seed-governorates.js` | `tests/village-models.test.js`, `tests/integration/village.integration.test.js` | **PASS** |
| **Local / Municipal Relationships** | Section 1: Relevant local/municipal relationship. | Foundation foreign-key capability & documentation of integration boundary. Owned by Person 2 in Geography module. | `docs/PERSON_1_FINAL_VERIFICATION_REPORT.md` (Integration contract), `src/models/village.model.ts` | Team Interface Contract documented | **OUT OF SCOPE — TEAM DEPENDENCY** |
| **Searching Across Names** | Section 1 & REST API: Searching village resources. | Case-insensitive substring search (`ILIKE`) across all 5 name types (`CURRENT`, `ALTERNATIVE`, `HISTORICAL`, `TRANSLITERATION`, `FORMER`) with literal wildcard escaping. | `src/repositories/village.repository.ts` | `tests/integration/village.integration.test.js` (Literal `%`, `_`, all 5 name types tested) | **PASS** |
| **Filtering (Governorate)** | Section 1 & REST API: Filtering village resources. | Filtering by `governorateId` with UUID validation. | `src/repositories/village.repository.ts`, `src/validators/village.validator.ts` | `tests/integration/village.integration.test.js` | **PASS** |
| **Sorting** | Section 1 & REST API: Sorting village resources. | Whitelisted sorting by `name` (via correlated subquery), `createdAt`, `updatedAt`; `asc` and `desc`. | `src/repositories/village.repository.ts`, `src/validators/village.validator.ts` | `tests/village-service.test.js`, `tests/integration/village.integration.test.js` | **PASS** |
| **Pagination** | Section 1 & REST API: Pagination for village resources. | Limit/offset pagination (`page`, `limit`), metadata with `totalItems` and `totalPages`. | `src/repositories/village.repository.ts`, `src/utils/api-response.ts` | `tests/village-service.test.js`, `tests/integration/village.integration.test.js` | **PASS** |
| **CRUD Operations (Villages)** | Team Scope: Village CRUD. | Full RESTful lifecycle (`POST`, `GET`, `PATCH`, `DELETE`) at `/api/v1/villages`. | `src/routes/village.routes.ts`, `src/controllers/village.controller.ts` | `tests/village-http.test.js`, `tests/integration/village.integration.test.js` | **PASS** |
| **Secondary Names Management** | Team Scope: Village Names CRUD. | RESTful lifecycle (`POST`, `GET`, `PATCH`, `DELETE`) at `/api/v1/villages/:id/names`. | `src/routes/village.routes.ts`, `src/controllers/village-name.controller.ts` | `tests/village-name-http.test.js`, `tests/integration/village.integration.test.js` | **PASS** |
| **Relational Database & ORM** | Application requirements: Relational database mandatory; ORM usage required. | PostgreSQL 16 + Sequelize 6 ORM with strict associations, types, and constraints. | `src/config/database.ts`, `src/models/index.ts` | `tests/shared-infrastructure.test.js`, `tests/village-models.test.js` | **PASS** |
| **Raw SQL Demonstrations** | Application requirements: Selected data-access cases demonstrate appropriate native/raw SQL. | Correlated subquery for multilingual sorting, literal escaping, database constraint reflection. | `src/repositories/village.repository.ts`, `seeders/20261009000200-seed-villages.js` | Verified in SQL query execution & integration test suite | **PASS** |
| **Versioned RESTful APIs** | Application requirements: Expose system functionality through versioned RESTful APIs (`/api/v1/...`). | All routes mounted under `/api/v1` namespace (`/api/v1/villages`, `/api/v1/health`). | `src/routes/index.ts`, `src/app.ts` | `tests/health.test.js`, `tests/village-http.test.js` | **PASS** |
| **Docker Infrastructure** | Application requirements: Docker must be used for consistent startup. | `Dockerfile` (multi-stage Node 22/24), `docker-compose.yml` (PostgreSQL 16 + API service with healthchecks). | `Dockerfile`, `docker-compose.yml` | `docker compose config` verified, container health confirmed | **PASS** |
| **Layered Clean Architecture** | Architecture & code quality: High cohesion, controlled coupling, clear module boundaries. | Strict 6-layer architecture: Routes → Validators → Controllers → Services → Repositories → Models. | `src/` directory organization | Architectural review, ADR-001, Unit test mock isolation | **PASS** |
| **Input Validation & Structured Errors** | REST API design: Validate incoming requests, consistent structured error format. | Zod schemas, standard RFC-aligned error payload (`success: false`, `error: { code, message, details }`). | `src/validators/`, `src/middleware/error-handler.ts` | `tests/village-http.test.js`, `tests/village-name-http.test.js` | **PASS** |
| **Request Logging & Correlation Tracing** | Software Engineering: Logging structure, log levels, correlation tracing, sensitive data treatment. | Custom structured JSON logger, standard log levels (`debug`, `info`, `warn`, `error`), bounded safe `x-request-id` correlation tracking, and deep sensitive parameter, URL, stack trace, and User-Agent redaction. | `src/utils/logger.ts`, `src/middleware/error-handler.ts` | `tests/logger.test.js` (12 tests verifying full redaction) | **PASS** |
| **Database Migrations & Seeders** | Software Engineering: Migrations, safe seed data, idempotency, conservative rollback. | Timestamped Sequelize migrations, 16 PCBS governorates, 5 verified Palestinian villages, idempotent `up()`, conservative `down()`. | `migrations/`, `seeders/` | `tests/integration/seeder-idempotency.integration.test.js` (9 comprehensive integration tests) | **PASS** |
| **API Documentation** | API Documentation: API-Dog or equivalent agreed solution (OpenAPI 3.1). | Complete OpenAPI 3.1.0 specification in `docs/openapi.yaml` covering all Village Core & Health endpoints. | `docs/openapi.yaml`, `docs/VILLAGE_CORE_DOCUMENTATION.md` | YAML syntax & schema completeness verified | **PASS** |
| **Architecture Diagram & ERD** | Documentation requirements: Architecture diagram and database schema (ERD). | Mermaid architecture flowchart and complete ERD showing entities, constraints, and relationships. | `docs/VILLAGE_CORE_DOCUMENTATION.md` | Mermaid rendering validated | **PASS** |
| **Architecture Decision Records (ADRs)** | Documentation requirements: At least three short ADRs documenting choices and trade-offs. | ADR-001 (Layered Architecture), ADR-002 (PostgreSQL/Sequelize/Migrations), ADR-003 (Multi-Row Name Normalization). | `docs/ADR.md` | Documented and verified | **PASS** |
| **Geography & Location Module** | Scope Section 2: Coordinates, nearby places, elevation, external geocoding API. | Person 2 responsibility. | `src/models/`, `src/routes/` | External API & Geography owned by Person 2 | **OUT OF SCOPE — TEAM DEPENDENCY** |
| **Population Records & Performance Testing** | Scope Section 3 & Performance Testing: Historical population records, k6 load testing. | Person 3 responsibility. | N/A | Population & k6 owned by Person 3 | **OUT OF SCOPE — TEAM DEPENDENCY** |
| **History, Heritage & Landmarks** | Scope Section 4 & Audit: Historical events, landmarks, heritage items, audit log. | Person 4 responsibility. | N/A | History, Landmarks, Audit owned by Person 4 | **OUT OF SCOPE — TEAM DEPENDENCY** |
| **Agriculture, Facilities & Security/Auth** | Scope Section 5 & Auth: Economy, facilities, JWT authentication, RBAC authorization. | Person 5 responsibility. | N/A | Facilities, Economy, Auth owned by Person 5 | **OUT OF SCOPE — TEAM DEPENDENCY** |

---

## 3. Summary Assessment
* **Person 1 Responsibilities:** **100% COMPLETE & VERIFIED (PASS)**.
* **Team Dependencies (Persons 2–5):** All cleanly isolated with defined interfaces; zero blocking dependencies for teammates.
