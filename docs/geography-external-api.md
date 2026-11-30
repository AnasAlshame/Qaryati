# Geography, Nearby Places and External API

Scope of this document: the `Geography` and `NearbyPlace` features and the geocoding
integration. Design decisions are recorded as ADRs in [`docs/adr`](adr).

All responses use the shared formats: `{ "success": true, "data": ... }` and
`{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`.

## Endpoints

| Method | Path | Purpose | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/geography/:villageId` | Geographic data of a village. The governorate is read from the village, not duplicated. | 200 | 404 `VILLAGE_NOT_FOUND`, 404 `GEOGRAPHY_NOT_FOUND` |
| PUT | `/api/v1/geography/:villageId` | Create or replace the record. Always stored with source `MANUAL`. | 201 created, 200 replaced | 400 `VALIDATION_ERROR`, 404 `VILLAGE_NOT_FOUND` |
| GET | `/api/v1/geography/:villageId/suggestions` | Unverified candidates from the geocoding provider. **Saves nothing.** Query: `q` (optional override, 2-100 chars), `limit` (1-5, default 5). | 200 | 400, 404 `VILLAGE_NOT_FOUND`, 502/503/504 external service errors |
| GET | `/api/v1/nearby-places/:villageId` | List the nearby places of a village. | 200 | 404 `VILLAGE_NOT_FOUND` |
| POST | `/api/v1/nearby-places/:villageId` | Create a nearby place. | 201 | 400, 404 `VILLAGE_NOT_FOUND` / `RELATED_VILLAGE_NOT_FOUND`, 409 `NEARBY_PLACE_ALREADY_EXISTS` |
| PATCH | `/api/v1/nearby-places/:villageId/:placeId` | Partial update (at least one field). | 200 | 400, 404 `NEARBY_PLACE_NOT_FOUND`, 409 `NEARBY_PLACE_ALREADY_EXISTS` |
| DELETE | `/api/v1/nearby-places/:villageId/:placeId` | Delete a nearby place. | 204 | 404 `NEARBY_PLACE_NOT_FOUND` |

Request bodies (unknown fields are rejected with 400):

```json
// PUT /api/v1/geography/:villageId  (latitude and longitude required)
{ "latitude": 32.22, "longitude": 35.26, "locationDescription": "text",
  "elevationMeters": 550, "areaKm2": 4.2 }

// POST /api/v1/nearby-places/:villageId  (name and type required)
{ "name": "Nablus", "type": "CITY", "distanceKm": 5.5 }
// type: VILLAGE | CITY | OTHER; relatedVillageId (UUID) is allowed only for VILLAGE
```

`coordinatesSource` (geography) and `source` (nearby places) cannot be sent by clients.

## Data model decisions

- `geographies`: one row per village (unique `village_id`). Coordinates are `DOUBLE PRECISION`
  rather than `DECIMAL`, because the `pg` driver returns `DECIMAL` as strings.
- Database `CHECK` constraints back up the API validation: latitude -90..90, longitude
  -180..180, elevation -500..3000 m (negative values are valid near the Dead Sea), area > 0.
- `nearby_places`: unique per village on `(village_id, lower(name), type)`; a place cannot
  be related to its own village; `related_village_id` is set to NULL if that village is deleted.
- Both tables reference `villages` with `ON DELETE CASCADE` for `village_id`.

## External API integration

Provider: OpenStreetMap Nominatim. Data is © OpenStreetMap contributors (ODbL); every
suggestion carries an `attribution` field that must be shown with the data.

The public Nominatim server has a
[usage policy](https://operations.osmfoundation.org/policies/nominatim/). The application is
built to comply, and the team must also follow it operationally:
no bulk or loop geocoding, no autocomplete, no calls from automated tests or load tests.

Structure (`src/external`):

| Part | Responsibility |
| --- | --- |
| `GeocodingProvider` interface | The port the application depends on; nothing else knows the provider. |
| `NominatimProvider` | Adapter: HTTP call, response validation, retry, throttle, cache. |
| `RequestThrottle` | Serializes requests and keeps at least `GEOCODER_MIN_INTERVAL_MS` between them. |
| `GeocodingCache` | In-memory TTL cache with a size limit. |
| `ExternalServiceError` family | Typed errors that extend `AppError`. |
| `geocoder.config.ts` | Zod-validated configuration with defaults. |

Behaviour:

- **Timeout:** each attempt is aborted after `GEOCODER_TIMEOUT_MS`.
- **Retry:** only for timeouts, network failures and 5xx, up to `GEOCODER_MAX_RETRIES`, with
  exponential backoff (1 s, 2 s, ...). Never for 429, other 4xx (including 404, which means a
  wrong base URL) or invalid responses. The last error is rethrown as is.
- **Rate limit:** at most one request per second (configuration below 1000 ms is rejected at
  startup). Retries also pass through the throttle.
- **Cache:** successful lookups, including empty ones, are cached; errors never are. Callers
  receive copies, and identical concurrent lookups share one provider request.
- **Validation:** the provider response is validated with Zod (shape and coordinate ranges).
- **Logging:** one JSON line per event (`geocode.request`, `geocode.retry`, `geocode.failed`,
  `geocode.cache_hit`). Fields: `timestamp` (ISO 8601), `level`, `message`, `provider`,
  `requestId` (one UUID per geocode call, shared by all its retries), `httpStatus` (when the
  provider answered), `durationMs` and `code` (on failure). Raw provider payloads and response
  bodies are never logged.

| Situation | HTTP status | Code |
| --- | --- | --- |
| Provider did not answer in time | 504 | `EXTERNAL_SERVICE_TIMEOUT` |
| Network failure or provider 5xx | 502 | `EXTERNAL_SERVICE_UNAVAILABLE` |
| Provider rejected the request (4xx) | 502 | `EXTERNAL_SERVICE_REJECTED` |
| Unexpected or malformed response | 502 | `EXTERNAL_SERVICE_INVALID_RESPONSE` |
| Provider returned 429 | 503 | `EXTERNAL_SERVICE_RATE_LIMITED` |

Configuration (environment variables, all optional):

| Variable | Default | Notes |
| --- | --- | --- |
| `GEOCODER_BASE_URL` | `https://nominatim.openstreetmap.org` | Change it to switch to another Nominatim instance without code changes. |
| `GEOCODER_USER_AGENT` | `Qaryati-Backend/0.1 (An-Najah University course project)` | Should identify the application; add a contact in your local `.env`. |
| `GEOCODER_TIMEOUT_MS` | 5000 | 500-30000 |
| `GEOCODER_MAX_RETRIES` | 2 | 0-5 |
| `GEOCODER_MIN_INTERVAL_MS` | 1000 | Not below 1000. |
| `GEOCODER_CACHE_TTL_SECONDS` | 86400 | 0 disables the cache. |
| `GEOCODER_CACHE_MAX_ENTRIES` | 500 | |

### Example: unreachable provider

Test with `GEOCODER_BASE_URL=http://10.255.255.1` and `GEOCODER_TIMEOUT_MS=1000`. The call
makes three attempts (one request plus two retries) with backoff, shares one `requestId`,
and ends with `EXTERNAL_SERVICE_TIMEOUT` (HTTP 504) after about 6 seconds. The server keeps
running.

```json
{"timestamp":"2026-11-29T03:18:40.492Z","level":"warn","message":"geocode.failed","provider":"nominatim","requestId":"f29fbbfb-d232-4c02-b644-4f989ed86019","durationMs":1006,"code":"EXTERNAL_SERVICE_TIMEOUT"}
{"timestamp":"2026-11-29T03:18:40.493Z","level":"warn","message":"geocode.retry","provider":"nominatim","requestId":"f29fbbfb-d232-4c02-b644-4f989ed86019","attempt":1,"delayMs":1000,"code":"EXTERNAL_SERVICE_TIMEOUT"}
{"timestamp":"2026-11-29T03:18:42.497Z","level":"warn","message":"geocode.failed","provider":"nominatim","requestId":"f29fbbfb-d232-4c02-b644-4f989ed86019","durationMs":1002,"code":"EXTERNAL_SERVICE_TIMEOUT"}
{"timestamp":"2026-11-29T03:18:42.497Z","level":"warn","message":"geocode.retry","provider":"nominatim","requestId":"f29fbbfb-d232-4c02-b644-4f989ed86019","attempt":2,"delayMs":2000,"code":"EXTERNAL_SERVICE_TIMEOUT"}
{"timestamp":"2026-11-29T03:18:45.500Z","level":"warn","message":"geocode.failed","provider":"nominatim","requestId":"f29fbbfb-d232-4c02-b644-4f989ed86019","durationMs":1001,"code":"EXTERNAL_SERVICE_TIMEOUT"}
```

## Data quality and provenance

Provider results are **suggestions, not facts**. For the village Salem (Nablus governorate),
the provider returned a street in Tulkarm and a pharmacy on a street named "Nablus" in
Qalqilya. Therefore:

1. `GET .../suggestions` returns candidates and stores nothing.
2. A person checks a candidate and saves it with `PUT .../geography/:villageId`, which
   records it as `MANUAL`.
3. Clients cannot send `coordinatesSource`, so provenance cannot be claimed falsely.
   The value `GEOCODING_PROVIDER` is reserved for a future, verified enrichment flow.

See the ADRs for the reasoning.

## Tests

Run `docker compose exec api npm test`. Geography and nearby-place tests mock the repositories
or services; the provider tests mock `fetch` and use fake timers. No test calls the real
geocoding service.

## Known limitations

- The `POST` path is `/api/v1/nearby-places/:villageId` (the village is in the path), which
  differs from the task table's `POST /api/v1/nearby-places`.
- Writes (`PUT /geography`, nearby-place `POST`/`PATCH`/`DELETE`) and geocoder suggestions need an
  EDITOR or ADMIN bearer token (see [SECURITY_ACCESS_CONTROL.md](SECURITY_ACCESS_CONTROL.md)). Reads are
  public. Audit logging is not yet applied to these endpoints.
- The cache and the throttle are per process (in memory). Running several instances would
  multiply the request rate to the provider.