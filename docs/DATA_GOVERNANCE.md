# Data Governance: Information Lifecycle, Permissions and Data Quality

This document answers two questions from the specification:

1. Who may **create, edit, verify and remove** each type of information?
2. How does the platform handle **conflicting, incomplete and unverified** information?

Every rule below is implemented in code. The evidence column names the test that proves it. Roles: **VIEWER** (default, read-only), **EDITOR** (curator), **ADMIN** (curator plus destructive and system operations). Anonymous users may read everything public. See [SECURITY_ACCESS_CONTROL.md](SECURITY_ACCESS_CONTROL.md) for the endpoint-level matrix and authentication policy.

## 1. Lifecycle permissions per information type

"Verify" means the step where a curator confirms information or records its confidence. Every create, edit and remove is written to the append-only audit trail with the authenticated actor, in the same transaction ([ARCHITECTURE.md §6](ARCHITECTURE.md#6-audit-trail)).

| Information type | Create | Edit | Verify | Remove | Evidence |
|---|---|---|---|---|---|
| Governorates | Reference data from the PCBS seeder (no API write) | Migration only | Official PCBS list | Never (RESTRICT while villages reference it) | `seed-governorates`, `administrative-structure.integration` |
| Local authorities | EDITOR | EDITOR (name, type; governorate is immutable) | EDITOR links villages; PostgreSQL enforces the same governorate | EDITOR (villages kept, link cleared) | `administrative-structure.integration` |
| Village identity (current names, origin, governorate, local authority) | EDITOR | EDITOR | EDITOR | **ADMIN only**, cascading to every module; the counts of removed rows are audited | `access-control.integration`, `audit-coverage.integration` ("records exactly which dependent rows…") |
| Secondary names (alternative, historical, transliteration, former) | EDITOR | EDITOR | EDITOR | EDITOR | `village-name-edge-cases.integration`, `audit-coverage.integration` |
| Geography (coordinates, elevation, area) | EDITOR (`PUT`) | EDITOR (`PUT` replaces) | Saving through `PUT` **is** the verification: stored as `coordinatesSource: MANUAL` | Only with the village (ADMIN) | `geography-service.test`, `audit-coverage.integration` |
| Geocoding suggestions | Never stored | — | EDITOR reviews unverified candidates, then saves one via `PUT` | — | `geography-suggestion-service.test`, ADR [suggestions not auto-saved](adr/geocoding-suggestions-not-auto-saved.md) |
| Nearby places | EDITOR | EDITOR (a manual edit sets `source: MANUAL`) | EDITOR | EDITOR | `nearby-place-service.test`, `audit-coverage.integration` |
| Sources (citations) | EDITOR | Not editable: a published citation is immutable, so records keep pointing at what they cited | Duplicate citations rejected (409) | Not deletable while referenced (FK `RESTRICT`); no delete endpoint | `population.integration` |
| Population estimates | EDITOR | EDITOR (`PUT` replaces one estimate) | Each estimate is tied to its source | EDITOR | `population.integration`, `audit-coverage.integration` |
| Historical overview | EDITOR (revision 1) | EDITOR appends a new **revision** with `baseRevision`; earlier revisions are kept | Optimistic concurrency: a stale edit returns 409 | Only with the village (ADMIN) | `history.integration` ("keeps earlier revisions…", "only one of two concurrent…") |
| Timeline events | EDITOR | Not edited in place: a correction is a new event with its own sources and `certainty` | EDITOR sets `certainty` (CONFIRMED, PROBABLE, DISPUTED) and `isApproximate` | Only with the village (ADMIN) | `history.integration` ("keeps conflicting accounts…") |
| Heritage items | EDITOR | Not edited in place (see §3) | Optional structured source references (≤ 20, validated); duplicates per category rejected | Only with the village (ADMIN) | `heritage-landmark.integration` |
| Landmarks | EDITOR | Not edited in place (see §3) | Optional structured source references; coordinates both or neither | Only with the village (ADMIN) | `heritage-landmark.integration` |
| Agricultural products, economic activities, facilities | EDITOR | EDITOR (the parent village is immutable) | EDITOR | EDITOR | `agriculture-rbac.integration`, `economy.integration`, `facilities.integration` |
| User accounts | Self-registration (always VIEWER); first ADMIN via `admin:bootstrap` | ADMIN changes role or active status (not their own) | — | Deactivation (ADMIN); no hard delete, so audit attribution stays resolvable | `user-admin.integration` |
| Audit trail | System only (inside each write transaction) | **Nobody**: the database trigger blocks UPDATE | — | **Nobody**: the database trigger blocks DELETE | `audit-coverage.integration` ("append-only…") |

Every row is enforced by the route guard (`tests/route-access-policy.test.js`, checked against the real router) and by real-JWT tests that try each forbidden role (`access-control.integration`).

## 2. Conflicting, incomplete and unverified information

| Situation | Policy | Mechanism | Evidence |
|---|---|---|---|
| Two sources give different populations for the same village and year | **Keep both.** Each estimate is stored with its source; nothing is averaged or overwritten. | Unique `(village_id, year, source_id)` | `population.integration` (second estimate for the same year from another source) |
| The same source is entered twice for the same year | Reject as a duplicate | Same unique key → 409 `POPULATION_RECORD_ALREADY_EXISTS` | `population.integration` (concurrent inserts: one 201, one 409) |
| Conflicting historical accounts (same date, different narratives) | **Keep both.** Mark confidence with `certainty` (`DISPUTED`) and attach sources to each | Events are unique only on an exact case-insensitive duplicate | `history.integration` ("keeps conflicting accounts but rejects an exact … duplicate") |
| Two editors revise the overview at the same time | The first wins; the second gets 409 and must rebase. No silent overwrite, and all revisions are kept | `baseRevision` check + unique `(village_id, revision)` | `history.integration` (stale revision, concurrent first revision) |
| Duplicate entity (village name in a governorate, citation, local authority, heritage item, landmark, nearby place) | Reject with a specific 409 code | Expression unique indexes (case- and space-insensitive) | Module integration tests |
| Dates known only partially (year, or year and month) | Store what is known; flag approximation | `PartialDate` (year required; month and day optional), `isApproximate`; CHECKs reject impossible dates | `history.integration` ("returns events chronologically, unknown precision first", "rejects invalid dates") |
| Optional facts unknown (English name, origin, elevation, area, distance, description, local authority, landmark location) | Store `null`, never invented placeholders | Nullable columns; the API returns explicit `null` | `administrative-structure.integration` (`localAuthority: null`), `heritage-landmark.integration` ("accepts a landmark without a known location") |
| Coordinates partly known | Reject half-coordinates | CHECK `(latitude IS NULL) = (longitude IS NULL)` | `heritage-landmark.integration` |
| Unverified external data (geocoder) | Never saved automatically; shown only as candidates with provider and attribution | Suggestions endpoint is read-only; the API writes only `MANUAL` coordinates | ADR, `geography-suggestion-service.test` |
| Data from a provider later corrected by a person | The manual edit wins and is marked | `nearby_places.source` becomes `MANUAL` on edit | `nearby-place-service.test` |
| Who said what, and when | Every change is attributable | Audit entry: actor, role, timestamp, diff | `audit-coverage.integration` |
| Where a fact comes from | Population → normalized `sources`; history, heritage, landmarks → structured JSON references (title, author, publisher, year, URL, pages, note) | FK `RESTRICT` / Zod schema | `population.integration`, `history.integration` |

### Why two provenance models

- **Population:** figures are compared across many villages and years from a small set of reusable publications (censuses, statistical surveys), so a normalized `sources` table gives deduplication and referential integrity.
- **History, heritage and landmarks:** narrative entries usually cite page-level references specific to that entry (author, pages, notes), so a structured JSON reference per entry fits better.

Both models are validated, both are returned with the data, and both are covered by the audit trail.

## 3. Why some narrative resources are not edited or deleted in place

Timeline events, heritage items and landmarks are cultural and historical records where the history of claims matters as much as the latest claim:

- **Corrections stay visible:** a correction is a new entry with its own sources and certainty, so conflicting accounts remain visible instead of disappearing. The historical overview applies the same idea through revisions.
- **Audit and curation still apply:** creation is audited and curator-only, and everything for a village can be removed by an ADMIN through village deletion, which audits the counts of removed rows.
- **The specification:** in-place PATCH/DELETE for these resources is not required by the specification (reviewer's reading of the official document). Adding it later would be additive: a route, a validator and an audited service method, following the pattern of the other modules.
