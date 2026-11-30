# ADR: Transactional, append-only audit trail for every write

- Status: Accepted
- Date: 2026-11-30

## Context

The project requires that important modifications are traceable to a real user. Person 4 built a shared `AuditService`, but only history, heritage and landmark writes used it, and those writes could not run in production (see [central-access-policy.md](central-access-policy.md)). The other nine write paths recorded nothing. The audit table could also be edited or deleted like any other table.

## Decision

- **Every write is audited:** each service that creates, updates or deletes domain data records an audit entry through the existing `AuditService.record(entry, transaction)`. This covers villages and names, local authorities, geography, nearby places, sources, population, history, heritage, landmarks, agriculture, economy, facilities and user access. The service requires the caller's transaction, so the change and its entry commit or roll back together. Services that had no transaction (Population, Sources, Person 5 modules) now open one.
- **Trusted actor only:** the actor comes from `getAuthenticatedActor(req)`, never from input. Strict Zod schemas reject `actorId` or `createdBy` fields with 400.
- **Useful change records:** `UPDATE` entries store only the changed fields. Credential-like keys are redacted before storage.
- **Append-only at the database level:** a `BEFORE UPDATE OR DELETE` trigger on `audit_logs` raises an error. `TRUNCATE` stays possible for disposable test databases. Entries have no foreign key to `villages`, so they outlive deleted villages.
- **Read access:** `GET /api/v1/audit-logs` (ADMIN, filters, pagination) is the only API access, and it is read-only.

## Consequences

- Every write costs one extra insert in the same transaction (included in the measured 16 ms p95 for writes).
- A failure to store an audit entry fails the request with 500 and leaves the data unchanged (integration-tested per module).
- Removing history requires an explicit migration. Retention or archiving must be designed deliberately, not done ad hoc.
- Benchmark cleanup cannot remove audit rows; benchmarks therefore run on disposable databases.

## Alternatives considered

- **Database triggers capturing every row change:** these see no application actor without session variables, and record noise (timestamps, cascades) instead of domain events.
- **Asynchronous audit queue:** decouples latency, but loses atomicity. The audit could claim changes that rolled back, or miss changes that committed.
- **Per-module audit tables:** duplicated logic, and no single trail to query.
