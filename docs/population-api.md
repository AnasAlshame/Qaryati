# Population history and sources API

All paths start with `/api/v1`. IDs are UUIDs, consistent with Village Core.

Reads are public. `POST`, `PUT` and `DELETE` require a bearer token for an EDITOR or ADMIN (401 or 403 otherwise), and every write is recorded in the audit trail in the same transaction. The full machine-readable contract is in [openapi.yaml](openapi.yaml).

## Sources

- `POST /api/v1/sources` creates a source and returns **201**. Submit a title and at least one non-null citation. A supplied URL must use HTTP or HTTPS. Leading and trailing whitespace is trimmed, and blank strings are invalid. Omitted citation fields are returned as null.
- `GET /api/v1/sources` returns **200** with a page of sources ordered by title, then ID, plus `pagination` metadata. Query parameters: `page` (default 1), `limit` (default 20, max 100) and `search` (case-insensitive match on title or reference).

Source text containing a NUL character is rejected. After trimming, the combination of title, URL and textual reference identifies an exact duplicate. The comparison is case-sensitive, and an omitted citation field is equivalent to null. Two editions with the same title and distinct references can coexist.

Either of these is a valid POST body.

```json
{"title":"Census of Palestine 1922","url":"https://example.com/census","reference":null}
```

```json
{"title":"Village Statistics 1945","reference":"Government of Palestine, Village Statistics, 1945","url":null}
```

Example POST response. GET uses the same wrapper with an array of these source objects and a `pagination` object.

```json
{
  "success": true,
  "data": {
    "id": "33333333-3333-4333-8333-333333333333",
    "title": "Census of Palestine 1922",
    "url": "https://example.com/census",
    "reference": null,
    "createdAt": "2026-11-26T10:00:00.000Z",
    "updatedAt": "2026-11-26T10:00:00.000Z"
  }
}
```

## Population records

- `POST /api/v1/population` creates a record and returns **201**.
- `GET /api/v1/population/:villageId` returns **200** with the village's records. Each includes its source. Records are sorted by year ascending, then by source ID ascending. An existing village with no records returns `{"success":true,"data":[]}`.
- `PUT /api/v1/population/:id` replaces all four input fields and returns **200**.
- `DELETE /api/v1/population/:id` deletes the record and returns **204** with an empty body.

`:villageId` identifies the village in GET. `:id` identifies the population record in PUT and DELETE. POST and PUT both require an existing `villageId` and `sourceId`, a positive integer `year`, and a non-negative integer `population`. Both numbers must fit PostgreSQL's integer range.

Example POST body. Send the same four fields for PUT, with their replacement values.

```json
{
  "villageId": "22222222-2222-4222-8222-222222222222",
  "sourceId": "33333333-3333-4333-8333-333333333333",
  "year": 1922,
  "population": 750
}
```

POST and PUT return one record in `data`, with its own ID, the four input fields and timestamps.

```json
{
  "success": true,
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "villageId": "22222222-2222-4222-8222-222222222222",
    "sourceId": "33333333-3333-4333-8333-333333333333",
    "year": 1922,
    "population": 750,
    "createdAt": "2026-11-26T10:00:00.000Z",
    "updatedAt": "2026-11-26T10:00:00.000Z"
  }
}
```

GET returns an array of records with the additional `source` field.

```json
{
  "success": true,
  "data": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "villageId": "22222222-2222-4222-8222-222222222222",
      "sourceId": "33333333-3333-4333-8333-333333333333",
      "year": 1922,
      "population": 750,
      "createdAt": "2026-11-26T10:00:00.000Z",
      "updatedAt": "2026-11-26T10:00:00.000Z",
      "source": {
        "id": "33333333-3333-4333-8333-333333333333",
        "title": "Census of Palestine 1922",
        "url": "https://example.com/census",
        "reference": null
      }
    }
  ]
}
```

## Errors and relationships

- **400** `VALIDATION_ERROR` for invalid input.
- **404** `VILLAGE_NOT_FOUND`, `SOURCE_NOT_FOUND`, or `POPULATION_RECORD_NOT_FOUND` when the applicable resource is missing.
- **409** `SOURCE_ALREADY_EXISTS` when a source with the same title, URL and textual reference already exists.
- **409** `POPULATION_RECORD_ALREADY_EXISTS` when POST or PUT conflicts with the same village, year and source. Estimates from distinct sources can coexist for the same village and year.

```json
{"success":false,"error":{"code":"POPULATION_RECORD_ALREADY_EXISTS","message":"This source already has a population record for the village and year"}}
```

Each population record requires one village and one source. PostgreSQL enforces uniqueness on `(village_id, year, source_id)`. Deleting a village cascades to its records. Deleting a source is restricted while any population record references it. Both foreign keys cascade on update.

The source uniqueness migration preserves existing rows. If exact duplicates already exist, it stops so the team can choose the source to retain and reconcile linked population records. To identify existing duplicates before applying the migration, run:

```sql
SELECT array_agg(id ORDER BY id) AS source_ids
FROM sources
GROUP BY title, url, reference
HAVING count(*) > 1;
```

```mermaid
erDiagram
    VILLAGES ||--o{ POPULATION_RECORDS : has
    SOURCES ||--o{ POPULATION_RECORDS : cites
    POPULATION_RECORDS {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        integer year
        integer population
    }
```
