# History, Heritage & Landmarks API (Person 4)

Scope: village historical overview, dated timeline events, cultural heritage items,
physical landmarks, and source/reference metadata. The shared audit trail is delivered
in a later milestone and will be added to this document.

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

## Authentication

`POST` endpoints require a trusted identity in `req.user`. Person 5's authentication
middleware will set it after verifying a JWT. That middleware is not on `main` yet, so
`POST` returns `401 AUTHENTICATION_REQUIRED` (fail closed). The API never takes the actor
from the request body, query string, or headers. `GET` endpoints are public reads.
Role-based permissions (for example, editor or admin only) are left to Person 5's
authorization middleware.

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
| 401 | `AUTHENTICATION_REQUIRED` | No trusted `req.user` |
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
| 401 | `AUTHENTICATION_REQUIRED` | No trusted `req.user` |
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
| 401 | `AUTHENTICATION_REQUIRED` | No trusted `req.user` |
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
| Unit (service) | `tests/history-service.test.js`, `tests/partial-date.test.js`, `tests/heritage-landmark-service.test.js` |
| HTTP (Supertest, mocked service) | `tests/history-http.test.js`, `tests/heritage-landmark-http.test.js` |
| PostgreSQL integration | `tests/integration/history.integration.test.js`, `tests/integration/heritage-landmark.integration.test.js` |

Run inside Docker:

```bash
docker compose exec api npm run build
docker compose exec api npm test
docker compose exec api npm run test:village:integration   # runs every suite in tests/integration
```

Write endpoints are tested through `tests/helpers/authenticated-app.js`. This test double
sets `req.user` the way the real authentication middleware will. Production code never
imports it.
