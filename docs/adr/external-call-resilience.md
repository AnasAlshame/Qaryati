# ADR: Resilience policy for external provider calls

- Status: Accepted
- Date: 2026-11-28

## Context

The project requires that external timeouts and failures never crash the system, that retry
behaviour is defined (or explained when unsuitable), that rate limits are respected, and that
caching is applied where useful. The public geocoding server is rate limited and can be slow
or unavailable.

## Decision

- **Timeout:** every attempt is aborted after `GEOCODER_TIMEOUT_MS` (default 5 s).
- **Retry:** only for timeouts, network failures and 5xx responses, because the request is an
  idempotent GET. Up to `GEOCODER_MAX_RETRIES` (default 2) with exponential backoff (1 s,
  then 2 s). After the last attempt the original error is rethrown, so a timeout stays a 504.
- **No retry** for 429 (retrying would only worsen the rate limiting), for other 4xx, or for
  invalid responses. A 404 is treated as a misconfiguration, not as "no results", because the
  search endpoint answers 200 with an empty list when nothing matches.
- **Throttle:** requests are serialized with at least `GEOCODER_MIN_INTERVAL_MS` between them
  (default and minimum 1000 ms, enforced at startup). Retries pass through the throttle too.
- **Cache:** in-memory, TTL 24 h by default, at most 500 entries. Successful lookups,
  including empty results, are cached; errors never are. Callers receive copies, and identical
  concurrent lookups share one provider request.
- **Validation:** the provider response is validated with Zod before use.
- **Errors:** typed errors extend `AppError`, so the shared handler answers with the standard
  format: 504 timeout, 502 unavailable / rejected / invalid response, 503 rate limited.
- **Logging:** structured JSON lines with duration and error code, never the response payload.

## Consequences

- A failing lookup returns a clean error instead of crashing or hanging. With the default
  settings the worst case is about 18 seconds (three attempts of 5 s plus 1 s and 2 s of
  backoff); lowering the timeout shortens it.
- Cache and throttle are per process and lost on restart. A multi-instance deployment would
  need a shared store.
- The throttle queue is not bounded, which is acceptable for explicit, low-volume
  lookups; a queue limit would be the next hardening step.
- Behaviour is covered by unit tests with a mocked `fetch` and fake timers, so no test calls
  the real service.

## Alternatives considered

- Retrying 429 responses: rejected, it risks being blocked by the provider.
- A circuit breaker: useful at higher volume, but unnecessary for explicit, low-volume
  lookups.
- A shared cache such as Redis: not needed for a single instance.
