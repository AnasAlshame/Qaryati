# Qaryati test console — reviewer guide

A small browser UI for trying every feature of the Qaryati REST API without Postman. It is
plain HTML, CSS and JavaScript with no build step. Docker Compose serves it with nginx at
**http://localhost:8090** and forwards `/api/*` to the API, so the backend configuration
does not change.

## 1. Start (about 3 minutes)

Requirements: Git and Docker Desktop (running).

```powershell
git clone https://github.com/AnasAlshame/Qaryati.git
cd Qaryati
git switch dev
Copy-Item .env.example .env
```

In `.env`, set `DB_PASSWORD` to any local password and `JWT_SECRET` to a long random value:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Then start everything:

```powershell
docker compose up --build -d
```

Wait until http://localhost:3000/api/v1/health shows `"status":"ok"`, then open
**http://localhost:8090**.

> Port already in use? Set `WEB_PORT`, `PORT` or `DB_PORT` in `.env` (for example
> `WEB_PORT=8091`, `DB_PORT=5433`) and run the command again.

## 2. Create the administrator (once)

Registration through the API always creates a read-only VIEWER, so the first ADMIN is
created from the command line:

```powershell
docker compose exec -e BOOTSTRAP_ADMIN_EMAIL=admin@example.org -e BOOTSTRAP_ADMIN_PASSWORD="ChangeMe-12chars" api npm run admin:bootstrap:dev
```

In the browser, click **Sign in** and use that email and password. Tokens last
15 minutes. When one expires, the page says so and you sign in again.

## 3. Suggested 10-minute tour

| # | What to do | What it shows |
|---|---|---|
| 1 | **Villages**: search `عين` or `Sebastia`, filter by governorate, sort, change "Per page" | Identity, multilingual names, filtering, sorting, pagination |
| 2 | Open a village → **Add demo data** | Fills every module through the API (values are labelled as illustrative) |
| 3 | **Identity & names**: Edit; add an alternative or historical name | Structured identity, name types, local authority |
| 4 | **Geography** → **Find coordinates (external API)** → pick a result → Save | Nominatim integration (timeout, retry, throttling, cache) and human verification |
| 5 | **Population**: chart, add or edit a record, pick a source | Population as yearly records with provenance |
| 6 | **History** → **Add a revision**; then set "Based on revision" to an older number | Overview revisions; `409 OVERVIEW_REVISION_CONFLICT` instead of a silent overwrite |
| 7 | **History** → **Add event** with an impossible date (30 Feb) | Validation error listing the invalid field |
| 8 | **Heritage & landmarks**, **Economy & facilities**: add, edit, delete | Cultural practice vs. physical place; agriculture, economy, facilities |
| 9 | **Sign out** → **Create account** → try to edit | New users are VIEWER. Write actions are hidden, and the API answers 403 |
| 10 | Sign in as ADMIN → **Admin → Users** (promote to EDITOR) and **Admin → Audit log** | Role-based access; who changed what and when |

The dark bar at the bottom shows the **last API request**: method, URL, status and
duration. Click it to see the JSON response, including the standard error format
`{ "success": false, "error": { "code", "message", "details" } }`.

Machine-readable API contract: http://localhost:8090/api/v1/openapi.json

## 4. Design notes

- `js/api.js` is the only module that calls `fetch`. It keeps the access token in
  `sessionStorage` and signs out on `401`.
- API data is inserted with `textContent`, never `innerHTML`. nginx sends a strict
  Content-Security-Policy (`script-src 'self'`, no inline scripts or styles).
- The UI hides actions the current role cannot perform. The backend still enforces every
  permission, so the UI is a convenience, not a security boundary.
- Demo data never sets a village location automatically. Geocoder results must be checked
  by a person (for example, `دير ياسين` also matches a street in Gaza).

## 5. Stop

```powershell
docker compose down
```

Do not add `--volumes` unless you want to erase the database.
