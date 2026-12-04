# ADR: Geocoding results are suggestions and are never saved automatically

- Status: Accepted
- Date: 2026-11-28

## Context

The project requires provenance for important data, a strategy for conflicting or incomplete
data instead of silent overwriting, and auditable changes. A geocoding provider matches free
text, and village names are ambiguous.

Evidence from manual tests for the village Salem in the Nablus governorate:

- `Salem, Nablus` returned a street in Tulkarm (about 25 km away).
- `سالم, نابلس` returned a pharmacy on a street named "Nablus" in Qalqilya. The governorate
  name matched a street name instead of locating the village.
- Restricting the search to Palestine (`countrycodes=ps`) and asking for five results still
  returned only the wrong result.

Saving the first result automatically would have stored a wrong location silently.

## Decision

- `GET /api/v1/geography/:villageId/suggestions` returns up to five candidates, each with
  `displayName`, coordinates and `attribution`, and **stores nothing**.
- The editor may retry with `?q=` (for example another transliteration).
- Coordinates are saved only through `PUT /api/v1/geography/:villageId`, after a person has
  checked a candidate. The record is stored with source `MANUAL`.
- Clients cannot send `coordinatesSource`: the request body is strict and answers 400, so a
  client cannot claim provider provenance.
- The enum value `GEOCODING_PROVIDER` is kept for a possible future automatic enrichment,
  which would need its own verification workflow and must never overwrite `MANUAL` data.

## Consequences

- Positive: no silent overwriting, clear provenance, and wrong provider results are visible
  to the editor (for example "pharmacy ... street").
- Negative: saving coordinates needs one extra manual step.
- The query is built from the Arabic name and the governorate. A structured search with
  separate fields could improve accuracy, but it was not pursued because the goal is a robust
  integration, not geocoding precision.

## Alternatives considered

- Save the first result automatically: rejected because of the evidence above.
- Save automatically only above a confidence threshold: no confidence measure was evaluated
  for this use, so it was deferred.
