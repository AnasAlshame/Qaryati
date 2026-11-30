# ADR: Local authorities linked to villages through a composite foreign key

- Status: Accepted
- Date: 2026-11-30

## Context

The specification asks for a village's administrative affiliation: its governorate and the relevant local or municipal relationship. Only the governorate was modelled. Palestinian villages are served by a municipality, village council, local council, joint services council or projects committee, each within one governorate. Some councils serve several villages, and some villages have no recorded authority.

## Decision

- **New table:** `local_authorities (id, governorate_id, name_ar, name_en, authority_type)`, with Arabic names unique per governorate (case- and whitespace-insensitive) and the type restricted by a CHECK.
- **Optional link:** `villages.local_authority_id` is nullable.
- **Same governorate guaranteed by PostgreSQL:** a composite FK `(local_authority_id, governorate_id) → local_authorities(id, governorate_id)`, backed by `UNIQUE (id, governorate_id)`, means a village can never reference an authority in another governorate, even through raw SQL.
- **Safe deletion:** `ON DELETE SET NULL (local_authority_id)` (PostgreSQL 15+ column list) unlinks villages when their authority is deleted, without touching the village's governorate.
- **No silent moves:** `ON UPDATE NO ACTION`, plus an API that does not allow changing an authority's governorate. `CASCADE` would silently move every linked village to another governorate.
- **Clear service errors:** the service checks the same rule first, so clients get `400 LOCAL_AUTHORITY_GOVERNORATE_MISMATCH` instead of a database error. Moving a village to another governorate requires a matching authority (or `null`) in the same request.

## Consequences

- The invariant holds regardless of code path (API, scripts, manual SQL); integration tests prove the raw-SQL case is rejected.
- One extra unique index on `local_authorities`.
- Authorities are reference data managed by editors (`/local-authorities`). No authorities are seeded, because no verified official list was available, and inventing data would violate the project's provenance goals.

## Alternatives considered

- **Free-text `municipality` column on villages:** no reuse, no integrity, and spelling variants.
- **Simple FK `local_authority_id → local_authorities(id)` plus a service check:** the rule would be bypassable outside the service.
- **Database trigger validating the governorate:** works, but is less declarative and less visible than a foreign key.
