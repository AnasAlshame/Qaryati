# ADR: Geocoding behind a provider interface, Nominatim as the first implementation

- Status: Accepted
- Date: 2026-11-28

## Context

The project must integrate at least one external geolocation API and keep the provider
isolated so it can be replaced with limited impact. OpenStreetMap Nominatim needs no API key
or billing, but its public server has a usage policy: low request rate, an identifying
User-Agent, attribution of the data, caching of results, and the ability to switch service
without a software update.

## Decision

- The application depends on a `GeocodingProvider` interface (`geocode(query) -> results`),
  never on Nominatim directly.
- `NominatimProvider` is the only class that knows the HTTP details, the query parameters and
  the response format.
- Base URL, User-Agent, timeout, retries, request interval and cache size come from
  validated configuration (`geocoder.config.ts`), so the service can be switched without
  changing code.
- One shared `Geocoder` instance exists for the whole process, because the rate limit and the
  cache must be process-wide.
- Services receive the provider through their constructor, so tests inject a fake.

## Consequences

- Replacing the provider means writing one adapter class and changing the composition point.
- Tests never need the network.
- The public server is only suitable for low-volume, user-triggered lookups. Bulk geocoding,
  autocomplete and load tests against it are not allowed.
- The rate limit and cache live in memory, so they are per process. Running several
  instances would need a shared limiter and cache (for example Redis).

## Alternatives considered

- Calling `fetch` directly from services: simpler, but couples business code to one provider
  and makes tests depend on the network.
- A commercial provider: needs keys and billing, which is out of scope for the project.
- A self-hosted Nominatim: removes the public policy limits but is heavy to operate.
