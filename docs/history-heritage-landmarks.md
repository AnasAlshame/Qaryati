# History, Heritage & Landmarks API (Person 4)

Scope: village historical overview, dated timeline events, cultural heritage items,
physical landmarks, source/reference metadata, and the shared audit trail used by the
whole team.

All responses follow the project envelope:

- Success: `{ "success": true, "data": ..., "pagination"?: {...} }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details"?: ... } }`

## Data model

```text
villages (Person 1)
 ├─< historical_overviews   village_id FK ON DELETE CASCADE, UNIQUE (village_id, revision)
 ├─< historical_events      village_id FK ON DELETE CASCADE
 ├─< heritage_items         village_id FK ON DELETE CASCADE, UNIQUE (village_id, category, lower(name))
 └─< landmarks              village_id FK ON DELETE CASCADE, UNIQUE (village_id, type, lower(name))

audit_logs                  village_id without FK; written by any module through AuditService
```

| Table | Purpose | Key rules |
|---|---|---|
| `historical_overviews` | Narrative history of a village, stored as append-only revisions | `revision >= 1`; highest revision is current; non-blank `summary`; `sources` is a JSON array |
| `historical_events` | Dated timeline entries | Partial dates (`start_year` required, month/day optional); `year <> 0`; day requires month; `end_year >= start_year`; unique per village on `(lower(title), start_year, start_month, start_day)` |
| `heritage_items` | Intangible cultural practices | `category` enum; non-blank `name`; no location |
| `landmarks` | Physical, locatable places | `type` enum; non-blank `name`; `latitude`/`longitude` both set or both null, within ±90/±180; optional `historical_period` |

### Heritage item vs. landmark

The distinction is **practice vs. place**:

| | `HeritageItem` (cultural practice) | `Landmark` (physical place) |
|---|---|---|
| Examples | Embroidery, olive-oil pressing, a traditional dish, terrace farming, a wedding custom | A spring, an archaeological tell, an old mosque or church, a traditional stone house, a viewpoint |
| Values | `CRAFT`, `FOOD`, `AGRICULTURAL_PRACTICE`, `CUSTOM`, `FOLKLORE`, `MUSIC_DANCE`, `DRESS`, `OTHER` | `ARCHAEOLOGICAL_SITE`, `TRADITIONAL_BUILDING`, `SPRING`, `RELIGIOUS_SITE`, `VIEWPOINT`, `OTHER` |
| Location | None | Optional coordinates |

A practice tied to a place, such as olive pressing at an old press building, is recorded
twice: the press as a `TRADITIONAL_BUILDING` landmark and the pressing as an
`AGRICULTURAL_PRACTICE` heritage item. The two sets of values never overlap, so the API
rejects a landmark type used as a heritage category and a heritage category used as a
landmark type.

### Why the overview is a separate table

The `villages` table belongs to Village Core (Person 1). Storing the overview in
`historical_overviews` keeps ownership clear and lets us keep every revision. The cost is
one extra query to read it. That query uses the `(village_id, revision)` unique index.

### Source / reference metadata

Person 3 owns the shared `Source` entity, which is not on `main` yet. Until it is, each
overview revision and event carries an inline `sources` array (JSONB):

```json
{ "title": "required", "author": "", "publisher": "", "year": 1945,
  "url": "https://…", "pages": "12-14", "note": "" }
```

Only `title` is required. At most 20 sources per record. Unknown fields are rejected.
**Integration point:** when Person 3's `sources` table lands, add join tables
(`historical_overview_sources`, `historical_event_sources`) that reference `sources.id`, and
accept `sourceIds` in the request. The inline array stays as a readable citation snapshot.
This milestone does not create a competing `sources` table.

## Incomplete and conflicting information

- **Partial dates:** a date is stored only to the precision that is known: year, year and
  month, or a full date. The API never fills in a month or day. Set `isApproximate: true`
  when the year itself is an estimate. BCE years are negative (`-1` = 1 BCE). There is no
  year 0.
- **Certainty:** events have `certainty` `CONFIRMED | PROBABLE | DISPUTED`. The default is
  `PROBABLE`.
- **Conflicting events:** competing accounts are kept as separate events with their own
  sources and can be marked `DISPUTED`. Only exact duplicates are rejected (same village,
  case-insensitive title, same start date).
- **Overview edits never silently overwrite:** each write appends a new revision. The
  client must send the `baseRevision` it read. If another revision was published in the
  meantime, the API returns `409 OVERVIEW_REVISION_CONFLICT` with `currentRevision`. The
  client must then re-read and decide. Earlier revisions stay in the database.
  Two concurrent first writes are settled by the unique `(village_id, revision)` index:
  one wins and the other gets 409.

## Authentication and permissions

Every `POST` route mounts the shared `requireEditor` chain from
`src/middleware/access-policy.ts`: `requireAuthentication` (verifies the Bearer JWT and
reloads the user from PostgreSQL), then `requireRole('ADMIN', 'EDITOR')`. Both run before
validation and the controller. The audit actor comes only from the resulting
`req.authenticatedUser`. The API never takes the actor from the request body, query string,
or headers. See [SECURITY_ACCESS_CONTROL.md](SECURITY_ACCESS_CONTROL.md) for the
system-wide matrix.

| Who | `GET` | `POST` |
|---|---|---|
| Anonymous | Allowed (public reads) | `401 UNAUTHORIZED` |
| Inactive account | Allowed | `401 UNAUTHORIZED` |
| `VIEWER` | Allowed | `403 FORBIDDEN` |
| `EDITOR`, `ADMIN` | Allowed | Allowed |

Error codes and messages come from Person 5's middleware. 401 responses also carry
`WWW-Authenticate: Bearer realm="qaryati-api"`.

## Audit trail (shared)

Every important change can be recorded in `audit_logs`:

| Column | Meaning |
|---|---|
| `actor_id`, `actor_role` | Who acted, from `req.authenticatedUser` only |
| `created_at` | When the change happened (append-only, no `updated_at`) |
| `action` | `CREATE`, `UPDATE` or `DELETE` |
| `entity_type`, `entity_id` | Which record changed, e.g. `Landmark` + its id |
| `village_id` | Owning village, if any (no FK, so history survives village deletion) |
| `changes` | JSONB `{ before, after }`. For `UPDATE`, only the changed fields are kept |

Indexes: `(entity_type, entity_id)`, `(actor_id, created_at)`, `(village_id, created_at)`.

**Atomicity.** `AuditService.record(entry, transaction)` requires the caller's
transaction. The change and its audit row commit together. If the audit insert fails, the
error propagates and the whole write rolls back (the client gets `500`, and no row and no
audit entry is left). Integration tests prove this for every Person 4 write.

**Sensitive data.** Before storing, values are converted to JSON and any key matching
password, secret, token, authorization, API key, credential, cookie, session or hash is
replaced with `[REDACTED]`.

**Conflicts.** A rejected write, such as `409 OVERVIEW_REVISION_CONFLICT` or a duplicate,
writes no audit row. An accepted overview revision records `supersedesRevision`, so the
change history shows which account replaced which.

There is no public audit endpoint. Reading the audit trail is an admin concern and can be
added later with Person 5's `requireRole('ADMIN')`.

### How teammates record their own changes

> Since integration, every module records its writes this way (villages, names, local authorities, geography, nearby places, sources, population, agriculture, economy, facilities, users). The table is append-only at the database level, and ADMINs can read it through `GET /api/v1/audit-logs`. See [ARCHITECTURE.md §6](ARCHITECTURE.md#6-audit-trail).

Call `auditService.record` inside the same transaction as your write, and build the actor
with `getAuthenticatedActor(req)` in the controller:

```ts
// controller
const record = await populationService.update(id, body, getAuthenticatedActor(req));

// service
import { auditService } from './audit.service';
import type { AuditActor } from '../interfaces/audit.interface';

async update(id: string, input: UpdatePopulationInput, actor: AuditActor) {
  return this.database.transaction(async (transaction) => {
    const existing = await this.repository.findById(id, { transaction, lock: transaction.LOCK.UPDATE });
    const before = serialize(existing);
    const updated = await this.repository.update(existing, input, { transaction });
    const after = serialize(updated);
    await auditService.record(
      { actor, action: 'UPDATE', entityType: 'PopulationRecord', entityId: id,
        villageId: after.villageId, before, after },
      transaction,
    );
    return after;
  });
}
```

Rules: always pass the transaction; never build the actor from request input; use the
entity's model name as `entityType`. Inject `AuditService` through the constructor, the way
Person 4's services do, if you want to mock it in unit tests.

## Endpoints

### POST /api/v1/history

Creates one history entry. `entryType` selects the shape.

**Overview revision**

```json
{
  "entryType": "OVERVIEW",
  "villageId": "0f9a…-uuid",
  "summary": "Narrative text (1–20000 chars)",
  "baseRevision": null,
  "sources": [{ "title": "Village archive", "year": 1945 }]
}
```

- Omit `baseRevision` (or send `null`) only when the village has no overview yet.
  Otherwise send the current `revision` number returned by `GET`.

Response `201`:

```json
{
  "success": true,
  "data": {
    "entryType": "OVERVIEW",
    "id": "uuid",
    "villageId": "uuid",
    "revision": 1,
    "summary": "Narrative text",
    "sources": [{ "title": "Village archive", "year": 1945 }],
    "createdAt": "2026-11-24T10:00:00.000Z",
    "updatedAt": "2026-11-24T10:00:00.000Z"
  }
}
```

**Timeline event**

```json
{
  "entryType": "EVENT",
  "villageId": "uuid",
  "title": "Event title (1–255 chars)",
  "description": "optional, nullable",
  "startDate": { "year": 1917, "month": 11 },
  "endDate": { "year": 1918 },
  "isApproximate": false,
  "certainty": "PROBABLE",
  "sources": [{ "title": "Newspaper", "publisher": "Example", "year": 1917 }]
}
```

Response `201`: `data` contains `entryType: "EVENT"`, `id`, `villageId`, `title`,
`description`, `startDate {year, month|null, day|null}`, `endDate` (object or `null`),
`isApproximate`, `certainty`, `sources`, `createdAt`, `updatedAt`.

Errors:

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Unknown `entryType`; invalid UUID; unknown field (including any client-supplied actor); blank text; year 0; day without month; impossible day (e.g. 1947-02-29); date in the future; end before start; bad source URL; `baseRevision < 1` |
| 401 | `UNAUTHORIZED` | No authenticated user, or the account is inactive |
| 403 | `FORBIDDEN` | Authenticated, but the role is not `ADMIN` or `EDITOR` |
| 404 | `VILLAGE_NOT_FOUND` | Village does not exist |
| 409 | `OVERVIEW_REVISION_CONFLICT` | `baseRevision` does not match the current revision; `details: { currentRevision, baseRevision }` |
| 409 | `HISTORICAL_EVENT_ALREADY_EXISTS` | Exact duplicate event; `details: { existingEventId }` |

Validation error example:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "body.startDate.day", "message": "Day requires month" }]
  }
}
```

### GET /api/v1/history/:villageId

Returns the current overview and the timeline for one village.

Query: `page` (default 1), `limit` (default 50, max 100). Unknown query parameters are
rejected. Pagination applies to `events`.

Timeline order: `startYear`, then `startMonth` and `startDay` with unknown values first,
then `createdAt`, then `id`. A year-only event appears before dated events in the same year.

Response `200`:

```json
{
  "success": true,
  "data": {
    "villageId": "uuid",
    "overview": { "entryType": "OVERVIEW", "revision": 2, "summary": "…", "sources": [] },
    "events": [
      { "entryType": "EVENT", "title": "…", "startDate": { "year": -1200, "month": null, "day": null },
        "endDate": null, "isApproximate": false, "certainty": "DISPUTED", "sources": [] }
    ]
  },
  "pagination": { "page": 1, "limit": 50, "totalItems": 1, "totalPages": 1 }
}
```

A village with no history returns `overview: null` and `events: []`.

Errors: `400 VALIDATION_ERROR` (invalid UUID or query), `404 VILLAGE_NOT_FOUND`.

### POST /api/v1/heritage

Requires authentication (see above).

```json
{
  "villageId": "uuid",
  "category": "AGRICULTURAL_PRACTICE",
  "name": "Dry-stone terracing (1–255 chars)",
  "description": "optional, nullable, max 10000 chars",
  "sources": [{ "title": "Agricultural survey", "year": 1990 }]
}
```

Response `201`:

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "villageId": "uuid",
    "category": "AGRICULTURAL_PRACTICE",
    "name": "Dry-stone terracing",
    "description": null,
    "sources": [{ "title": "Agricultural survey", "year": 1990 }],
    "createdAt": "2026-11-25T10:00:00.000Z",
    "updatedAt": "2026-11-25T10:00:00.000Z"
  }
}
```

Errors:

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid UUID; unknown `category` (including landmark types); blank `name`; unknown field such as `coordinates` or a client-supplied actor; invalid source |
| 401 | `UNAUTHORIZED` | No authenticated user, or the account is inactive |
| 403 | `FORBIDDEN` | Authenticated, but the role is not `ADMIN` or `EDITOR` |
| 404 | `VILLAGE_NOT_FOUND` | Village does not exist |
| 409 | `HERITAGE_ITEM_ALREADY_EXISTS` | Same village, category, and case-insensitive name; `details: { existingHeritageItemId }` |

### GET /api/v1/heritage/:villageId

Query: `page` (default 1), `limit` (default 20, max 100), optional `category`. Unknown query
parameters are rejected. Order: `category`, `name`, `id`.

Response `200`: `{ "success": true, "data": [ <heritage item> ], "pagination": {...} }`.
A village with no items returns `data: []`.

Errors: `400 VALIDATION_ERROR`, `404 VILLAGE_NOT_FOUND`.

### POST /api/v1/landmarks

Requires authentication (see above).

```json
{
  "villageId": "uuid",
  "type": "ARCHAEOLOGICAL_SITE",
  "name": "Village tell (1–255 chars)",
  "description": "optional, nullable",
  "historicalPeriod": "Bronze Age (optional, nullable)",
  "coordinates": { "latitude": 31.912345, "longitude": 35.212345 },
  "sources": [{ "title": "Excavation report", "year": 1972 }]
}
```

`coordinates` is optional. When present, both `latitude` (−90 to 90) and `longitude`
(−180 to 180) are required numbers. They are stored as `DECIMAL(9,6)`, which is about 0.1 m
precision.

Response `201`: `data` contains `id`, `villageId`, `type`, `name`, `description`,
`historicalPeriod`, `coordinates` (`{ latitude, longitude }` as numbers, or `null`),
`sources`, `createdAt`, `updatedAt`.

Errors:

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid UUID; unknown `type` (including heritage categories); blank `name`; coordinates out of range, incomplete, or not numbers; unknown field; invalid source |
| 401 | `UNAUTHORIZED` | No authenticated user, or the account is inactive |
| 403 | `FORBIDDEN` | Authenticated, but the role is not `ADMIN` or `EDITOR` |
| 404 | `VILLAGE_NOT_FOUND` | Village does not exist |
| 409 | `LANDMARK_ALREADY_EXISTS` | Same village, type, and case-insensitive name; `details: { existingLandmarkId }` |

### GET /api/v1/landmarks/:villageId

Query: `page` (default 1), `limit` (default 20, max 100), optional `type`. Unknown query
parameters are rejected. Order: `type`, `name`, `id`.

Response `200`: `{ "success": true, "data": [ <landmark> ], "pagination": {...} }`.
A village with no landmarks returns `data: []`.

Errors: `400 VALIDATION_ERROR`, `404 VILLAGE_NOT_FOUND`.

## Tests

| Layer | File |
|---|---|
| Unit (service) | `tests/history-service.test.js`, `tests/partial-date.test.js`, `tests/heritage-landmark-service.test.js`, `tests/audit-service.test.js` |
| HTTP (Supertest, mocked service) | `tests/history-http.test.js`, `tests/heritage-landmark-http.test.js` |
| PostgreSQL integration | `tests/integration/history.integration.test.js`, `tests/integration/heritage-landmark.integration.test.js`, `tests/integration/audit.integration.test.js` |

Run inside Docker:

```bash
docker compose exec api npm run build
docker compose exec api npm test
docker compose exec api npm run test:village:integration   # runs every suite in tests/integration
```

Write endpoints are tested with genuine signed JWTs through the real authentication
middleware. HTTP unit tests use `tests/helpers/auth.js`, which stubs only the database
profile lookup. Integration tests use `tests/integration/helpers/auth-session.js`, which
creates real users and roles in the test database.
