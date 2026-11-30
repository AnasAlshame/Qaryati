# ADR: Generate the OpenAPI document from the route validators

- Status: Accepted
- Date: 2026-11-30

## Context

API documentation existed as two hand-written specifications (Village Core, and Person 5's modules) plus Markdown for the other modules. Seven modules had no machine-readable contract. Hand-written YAML had already drifted: the Village Core spec asserted that no endpoint required authentication, and a test enforced that outdated claim.

## Decision

- **Generated document:** `src/docs/openapi-document.ts` builds one OpenAPI 3.1 document for every endpoint.
  - **Request schemas:** generated from the same Zod schemas the routes validate with (`z.toJSONSchema`, input mode), normalized to idiomatic OpenAPI 3.1 (`type: [x, 'null']`, `format: uuid`).
  - **Security:** each operation's `security` and its 401/403 responses come from the permission matrix.
  - **Response envelopes:** declared once per resource. Component names and operationIds from the earlier specifications are kept, so existing clients and teammates' contract tests stay valid.
- **Published two ways:** `npm run docs:openapi` writes `docs/openapi.yaml` (committed and reviewable), and `GET /api/v1/openapi.json` serves the same document live.
- **Contract tests:**
  - The committed file must equal the generated document.
  - Every registered route has exactly one operation.
  - Spectral (official OAS ruleset) reports zero errors and zero warnings.
  - `npm run docs:openapi:validate` also runs swagger-parser.

## Consequences

- A change to a validator or route without regenerating the document fails CI, so documentation cannot drift silently.
- Constraints Zod cannot express (refinements such as "at least one field") need explicit hints in the builder (`minProperties: 1`).
- One known contract quirk is documented rather than hidden: `GET /population/{id}` takes a village ID while `PUT`/`DELETE` on the same template take a record ID. Changing it would break Person 3's existing clients.
- The separate `docs/person5.openapi.yaml` was removed. Its operations, operationIds and contract assertions now apply to the unified document.

## Alternatives considered

- **Hand-maintained YAML:** already drifted, and requires duplicating every constraint.
- **Annotation libraries (e.g. swagger-jsdoc):** comments drift just like YAML, and add a dependency.
- **Code-first framework migration (e.g. NestJS, tsoa):** a large rewrite of five working modules, for no functional gain.
