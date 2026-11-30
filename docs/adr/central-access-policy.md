# ADR: One central access policy for every route

- Status: Accepted
- Date: 2026-11-30

## Context

After the five modules were integrated, the system had two authorization mechanisms:

- Person 5's `requireAuthentication` + `requireRole` on its own routes.
- Person 4's `requireWriteAccess`, which expected an identity that nothing on its routes ever set.

Villages, geography, nearby places, sources and population had no protection at all. A live check showed anonymous `DELETE /villages/:id` returning 204, while an EDITOR got 401 on `POST /history`. The tests did not catch either problem, because a test double injected a fake user.

## Decision

- **One policy module:** `src/middleware/access-policy.ts` exports `authorize(...roles)` and the presets `requireEditor` (ADMIN, EDITOR) and `requireAdmin`. Each preset is the ordered pair `[requireAuthentication, requireRole(...)]`, so authentication always runs before authorization, validation, controllers and audit.
- **Reads public, writes EDITOR:** reads stay public. Writes require EDITOR. Destructive or system-level operations require ADMIN: deleting a village (which cascades into every module), managing users, and reading the audit trail.
- **Single permission matrix:** `src/docs/permission-matrix.ts` holds the matrix. A route-inventory test walks the real Express router and fails if a route is missing from the matrix or its middleware chain does not start with the exact shared guard. The same matrix generates the OpenAPI `security` sections.
- **Identity from the database:** the role and active flag are reloaded from the database on every authenticated request, not taken from token claims.

## Consequences

- One mechanism to review and test, and a new route cannot ship without an explicit access decision.
- Demotion or deactivation takes effect on the next request, without a token blacklist.
- Each authenticated request costs one primary-key lookup on `users` (measured negligible: 30 writes/s at 16 ms p95; see [PERFORMANCE.md](../PERFORMANCE.md)).
- Person 4's `requireWriteAccess` was removed. `getAuthenticatedActor` remains as the trusted actor reader and fails closed.

## Alternatives considered

- **Role claims in the JWT:** saves the lookup, but role changes would only apply when tokens expire, and a leaked token would keep its role.
- **Global `app.use(requireAuthentication)` with exceptions:** easy to misconfigure for public reads, and harder to read per route.
- **Per-module guards:** this is what caused the integration failure.
