# Security: Authentication, Authorization and Access Control

This document is the single reference for who may call what. The matrix below is enforced in code and checked by tests:

- `tests/route-access-policy.test.js` walks every route registered on the API router. It fails if a route is missing from the matrix, if a protected route is not guarded, or if a guard is in the wrong order.
- `tests/integration/access-control.integration.test.js` exercises every protected route with real users and real JWTs against PostgreSQL.
- `tests/openapi-contract.test.js` checks that `docs/openapi.yaml` documents the same security.

The matrix data lives in `src/docs/permission-matrix.ts` (tests and the OpenAPI generator import it). Change it together with the routes and this table.

For what each role may do to each type of information (create, edit, verify, remove), including revision-based resources, see [DATA_GOVERNANCE.md](DATA_GOVERNANCE.md).

## Roles

| Role | Granted by | Purpose |
|---|---|---|
| `VIEWER` | Self-registration (`POST /auth/register`), always | Read access, the same as anonymous, plus `GET /auth/me` |
| `EDITOR` | An ADMIN through `PATCH /api/v1/users/:id` | Curates village knowledge: create, update and delete records in every module |
| `ADMIN` | The first one through `npm run admin:bootstrap` (credentials from environment variables, never HTTP); later ones promoted by an ADMIN | Everything EDITOR can do, plus whole-village deletion, user management and audit-trail access |

Registration ignores any client attempt to choose a role. The request body is `.strict()`, so `role`, `roleId` or `isActive` fields get `400 VALIDATION_ERROR` and no account is created. Administrators cannot change their own role or status (`409 CANNOT_MODIFY_OWN_ACCOUNT`), so at least one active ADMIN always remains. Every role or status change is audited.

## Permission matrix

**PUBLIC**: no token. **AUTHENTICATED**: any active user. **EDITOR**: `ADMIN` or `EDITOR`. **ADMIN**: `ADMIN` only. All paths are relative to `/api/v1`.

| Module | Endpoint | Access |
|---|---|---|
| System | `GET /`, `GET /health`, `GET /openapi.json` | PUBLIC |
| Auth | `POST /auth/register`, `POST /auth/login` | PUBLIC (rate limited) |
| Auth | `GET /auth/me` | AUTHENTICATED |
| Users | `GET /users`, `PATCH /users/:id` (role, isActive) | **ADMIN** |
| Audit | `GET /audit-logs` (read-only) | **ADMIN** |
| Administrative | `GET /governorates`, `GET /local-authorities`, `GET /local-authorities/:id` | PUBLIC |
| Administrative | `POST /local-authorities`, `PATCH`/`DELETE /local-authorities/:id` | EDITOR (audited) |
| Village Core | `GET /villages`, `GET /villages/:id`, `GET /villages/:id/names` | PUBLIC |
| Village Core | `POST /villages`, `PATCH /villages/:id` | EDITOR |
| Village Core | `DELETE /villages/:id` (cascades to every module) | **ADMIN** |
| Village Core | `POST /villages/:id/names`, `PATCH`/`DELETE /villages/:id/names/:nameId` | EDITOR |
| Geography | `GET /geography/:villageId` | PUBLIC |
| Geography | `PUT /geography/:villageId` (saving verified coordinates) | EDITOR |
| Geography | `GET /geography/:villageId/suggestions` (calls the external geocoder) | EDITOR |
| Nearby Places | `GET /nearby-places/:villageId` | PUBLIC |
| Nearby Places | `POST /nearby-places/:villageId`, `PATCH`/`DELETE /nearby-places/:villageId/:placeId` | EDITOR |
| Sources | `GET /sources` | PUBLIC |
| Sources | `POST /sources` | EDITOR |
| Population | `GET /population/:villageId` | PUBLIC |
| Population | `POST /population`, `PUT`/`DELETE /population/:id` | EDITOR |
| History | `GET /history/:villageId` | PUBLIC |
| History | `POST /history` | EDITOR (audited) |
| Heritage | `GET /heritage/:villageId` | PUBLIC |
| Heritage | `POST /heritage` | EDITOR (audited) |
| Landmarks | `GET /landmarks/:villageId` | PUBLIC |
| Landmarks | `POST /landmarks` | EDITOR (audited) |
| Agriculture | `GET /villages/:villageId/agricultural-products[/:productId]` | PUBLIC |
| Agriculture | `POST`, `PATCH`, `DELETE` on the same resources | EDITOR |
| Economy | `GET /economy/:villageId[/:activityId]` | PUBLIC |
| Economy | `POST`, `PATCH`, `DELETE` on the same resources | EDITOR |
| Facilities | `GET /facilities?villageId=`, `GET /facilities/:facilityId` | PUBLIC |
| Facilities | `POST /facilities`, `PATCH`/`DELETE /facilities/:facilityId` | EDITOR |

### Decisions behind the matrix

- **Reads stay public.** The platform exists to share knowledge about villages, so every read endpoint except geocoder suggestions needs no account.
- **Village deletion is ADMIN-only.** `DELETE /villages/:id` cascades through names, geography, nearby places, population, history, heritage, landmarks, agriculture, economy and facilities. A single EDITOR mistake would erase the work of every module. Deleting an individual child record stays at EDITOR level, as Person 5 designed.
- **Geocoder suggestions need EDITOR.** The endpoint is the first half of the coordinate-verification workflow, and every call uses the shared external quota (the Nominatim policy allows 1 request per second). Leaving it public would let anyone exhaust the quota and get the server's IP blocked.

## Request pipeline

```
helmet → request logger → CORS → JSON body (1 MB) → router
  protected route: requireAuthentication → requireRole(...) → validateRequest → controller → service (→ audit)
```

- **Authentication runs first.** It comes before authorization, validation, controllers and audit. Every protected route mounts one of the chains in `src/middleware/access-policy.ts` (`requireEditor`, `requireAdmin`, `authorize(...)`). Each chain is `[requireAuthentication, requireRole(...)]`. The route guard test fails if a route doesn't start with that exact pair.
- **Anonymous and VIEWER requests are rejected before validation.** They can't use validation messages to learn about the API.
- **Identity is reloaded on every request.** `requireAuthentication` verifies the JWT, then loads the user and role from PostgreSQL. A demotion or deactivation therefore applies to an already-issued token on its next request, which the integration tests verify.
- **The audit actor is trusted.** `getAuthenticatedActor(req)` reads only `req.authenticatedUser`. Headers such as `X-User-Id` and `X-User-Role` are ignored. Body fields such as `actorId` and `actorRole` are rejected by the strict schemas. If a route ever forgot its guard, the function would fail closed with 401.

## Token and password policy

| Control | Implementation |
|---|---|
| Token format | HS256 JWT, `iss=qaryati-api`, `aud=qaryati-client`, `sub=<user UUID>`, no other claims (role is never trusted from the token) |
| Lifetime | 15 minutes (`expiresIn` and `maxAge` are both enforced). Login returns `expiresIn: 900` |
| Accepted algorithms | HS256 only. `none`, HS512, a wrong secret, issuer or audience, a non-UUID subject, tokens over 4096 characters, and malformed headers are all rejected |
| Secret | `JWT_SECRET` must be at least 32 bytes. The app refuses to start without it (`src/config/jwt-secret.ts`). Never commit it; `.env*` files are gitignored, and Docker Compose requires the variable to be set |
| Passwords | scrypt (N=32768, r=8, p=1), 16-byte random salt, 64-byte key, constant-time comparison. Length 12–128 characters at registration |
| Account enumeration | An unknown email, a wrong password and an inactive account all return the same `401 INVALID_CREDENTIALS` after equal hashing work (dummy hash) |
| Inactive accounts | Login and every existing token are refused with 401 |
| Brute force | `POST /auth/login`: 10 failed attempts per IP per 15 minutes. `POST /auth/register`: 10 per IP per hour. Both return `429 RATE_LIMIT_EXCEEDED` |
| Response hygiene | `Cache-Control: no-store` on login. Hashes are never serialized (the User default scope hides them) |

## Error responses

All authentication failures return exactly the same response, so the cause can't be learned from it:

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer realm="qaryati-api"

{ "success": false, "error": { "code": "UNAUTHORIZED", "message": "Authentication required" } }
```

The role check returns `403 { "code": "FORBIDDEN", "message": "Insufficient permissions" }`. Unexpected errors return `500 INTERNAL_SERVER_ERROR` with a generic message. Stack traces and SQL are only logged server-side, with redaction.

## CORS

- Configured through `CORS_ALLOWED_ORIGINS`: a comma-separated list of exact origins, such as `https://app.example.org,http://localhost:5173`. The default (empty) allows **no** cross-origin access.
- Startup validation rejects `*`, paths, trailing slashes and non-http(s) schemes.
- Credentials are never allowed, because the API uses bearer tokens, not cookies. Allowed methods are `GET, POST, PUT, PATCH, DELETE`. Allowed headers are `Authorization, Content-Type, X-Request-Id`.
- A preflight from an origin that isn't listed gets `403 CORS_ORIGIN_DENIED`. A simple request from one gets no CORS headers, so the browser blocks the response. Requests without an `Origin` header (curl, server-to-server, same-origin) are unaffected.

## Known limitations

- **In-memory rate-limit store.** Limits are per process and reset on restart. Use a shared store if the API is scaled horizontally.
- **No token revocation list.** Tokens live at most 15 minutes, and deactivation or demotion takes effect immediately through the per-request database lookup.
