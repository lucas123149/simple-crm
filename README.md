# simple-crm

**English** | [Português (Brasil)](README.pt-BR.md)

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Django 5.2](https://img.shields.io/badge/Django-5.2-092E20?logo=django&logoColor=white)](https://www.djangoproject.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)

A small open-source CRM that runs in Docker. You get a kanban sales pipeline, deals with a source, values, and a form that is unique to each pipeline, win/loss with a reason, filterable reports with CSV export, a token-authenticated REST API, and signed outbound webhooks with a retry queue. Day-to-day setup happens in the app itself — you should not need the Django admin for that.

There is also an inbound message endpoint meant to work with [simple-whatsapp-api](#contract-with-simple-whatsapp-api) (a separate project, not integrated yet).

**Stack:** Python 3.12 · Django 5.2 · Django REST Framework · drf-spectacular · Postgres 16 · gunicorn · Docker Compose. The UI is a React (Vite) app in the `frontend` container.

## Architecture

```
browser ─► frontend :5180  (React; nginx proxies /api and /media to web)
browser ─► web      :8100  (Django: /api/v1/, /admin, /contas; "/" redirects to the UI)
             worker          (webhook queue)        db (Postgres 16)
```

- **Django (`web`)** is the backend only: the REST API at `/api/v1/` (OpenAPI at `/api/schema/`, Swagger at `/api/docs/`), `/admin/`, `/contas/` (Django login, logout, and password reset), and `/media/`. The old server-rendered screens are gone; `/` redirects to `FRONTEND_URL`.
- **React (`frontend`)** is the UI. It talks to the API on the same origin (via the proxy), using a **session and CSRF**, as described in [`docs/frontend-contract.md`](docs/frontend-contract.md).
- API tokens are for **integrations** (Developer role). The UI uses the session.

## Features

- **Kanban per pipeline:** drag deals between stages, filter by tag, and search by deal, contact, or phone. The board shows open deals.
- **Deal modal:** clicking a card opens every detail without leaving the board — fields, the pipeline form, tags, a timeline with notes, and win/loss actions.
- **Deal fields:** title, contact, stage, **source** (Instagram, referral, and so on), **primary phone**, **primary email**, **sale value**, **recurring (monthly) value**, owner, tags, and the pipeline form answers.
- **Winning and losing are actions, not stages:** each stage can *allow a win* and/or *allow a loss*. The **Win**/**Lose** buttons appear only when the current stage allows it; a loss requires a reason. The deal stores a status (open, won, lost), a close date, and a reason, and it can be reopened.
- **Default form per pipeline:** text, number, date, select, or yes/no fields, required or optional. Required fields must be filled in before you can save, move, or win a deal — both in the UI and in the API.
- **Settings in the UI** (Configurator role): pipelines, stages (create, rename, reorder, delete), the pipeline form, tags, sources, webhooks, and email (SMTP).
- **Reports:** filter by status, pipeline, stage, tag, source, and date range, with totals and a full CSV export.
- **Profile:** each user can edit their own name, photo, email, and password. The photo shows up on cards and on the deal (owner).
- **Contacts** with E.164 phone numbers, tags, and a timeline.
- **REST API** at `/api/v1/` with token auth; OpenAPI at `/api/schema/` and Swagger at `/api/docs/`.
- **Outbound webhooks** signed with HMAC-SHA256, queued in the database, retried with exponential backoff, and available for manual resend.
- **Inbound messages** at `/api/v1/inbound/messages/`, idempotent.

## Running with Docker

You need Docker with Compose v2.24 or newer.

```bash
git clone https://github.com/lucas123149/simple-crm.git
cd simple-crm
cp .env.example .env        # set DJANGO_SECRET_KEY and POSTGRES_PASSWORD
docker compose up -d --build
```

Open <http://localhost:5180> for the React UI (`FRONTEND_PORT`). <http://localhost:8100> (`WEB_PORT`) serves the API, the Django admin, and Django login; the site root redirects to the UI (`FRONTEND_URL`). Migrations run when the `web` container starts. Compose starts four services:

| Service | Role |
|---|---|
| `db` | Postgres 16 (`pgdata` volume; the port is not published on the host) |
| `web` | Django app with gunicorn (profile photos live on the `media` volume) |
| `worker` | delivers the webhook queue (`python manage.py webhook_worker`) |
| `frontend` | production React build served by nginx, with `/api` and `/media` proxied to `web` |

The production image (`target: prod`) does not include test dependencies.

### React frontend in development

Vite with hot reload inside a container, with `frontend/` mounted from the host (`node_modules` stays in a container volume):

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build frontend
# back to the production build: docker compose up -d frontend
```

Or on the host (Node 24): `cd frontend && npm ci && npm run dev` (proxies to `http://localhost:8100`). Frontend tests: `npm test`. See [`docs/frontend-contract.md`](docs/frontend-contract.md) for details.

### Create an admin user

```bash
docker compose exec web python manage.py createsuperuser
```

### Sample data (optional)

```bash
docker compose exec web python manage.py seed_demo
```

Creates the **Vendas** pipeline (Novo, Contato, Proposta; winning is allowed only on Proposta, losing on every stage), a form (**Cidade da instalação**, required, and **Plano de interesse**, optional), tags, sources, and fictional contacts and deals. Labels are created in Portuguese.

The command is safe to run again: if **Vendas** already exists, it does not create or change deals, contacts, or stages. It only adds the required **Cidade da instalação** field when the pipeline still has no required fields (so you can try the block on moving a deal with the form incomplete). Existing deals stay without that answer until someone fills it in.

### Create an API token

```bash
docker compose exec web python manage.py drf_create_token <username>
```

### Access from the network or a domain

Add the host to `DJANGO_ALLOWED_HOSTS` and the full origin (scheme + host + port) to `DJANGO_CSRF_TRUSTED_ORIGINS`, for example:

```env
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,192.168.0.10
DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:8100,http://192.168.0.10:8100,http://192.168.0.10:5180
```

Then run `docker compose up -d` again so the change takes effect.

## Configuration (.env)

Copy `.env.example` to `.env` and adjust. Never commit `.env`.

| Variable | Default | Description |
|---|---|---|
| `DJANGO_SECRET_KEY` | — | required |
| `DJANGO_DEBUG` | `0` | set `1` only in development |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | accepted hosts, comma-separated |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | empty | origins for login/forms when you are not on localhost |
| `WEB_PORT` | `8100` | host port for Django (API, admin, login/password reset) |
| `FRONTEND_URL` | `http://localhost:5180` | UI URL in the browser: target of `/` and of login/logout under `/contas/` |
| `FRONTEND_PORT` | `5180` | host port for the React UI (5180 so it does not clash with Vite's usual 5173) |
| `FRONTEND_ALLOWED_HOSTS` | `localhost,127.0.0.1` | development only: hosts Vite will accept besides localhost |
| `POSTGRES_DB`/`POSTGRES_USER`/`POSTGRES_PASSWORD` | `simplecrm` | database |
| `WEBHOOK_TIMEOUT` | `5` | timeout per delivery attempt, in seconds |
| `WEBHOOK_MAX_ATTEMPTS` | `6` | total attempts before giving up |
| `WEBHOOK_RETRY_BASE_SECONDS` | `30` | backoff base interval (30 s, 1 min, 2 min, 4 min, …) |
| `WEBHOOKS_SYNC` | `0` | `1` runs the first attempt inside the request (useful for tests/debugging) |
| `AVATAR_MAX_MB` | `2` | maximum profile photo size |
| `BRAND_APP_NAME` | `simple-crm` | app name shown in the UI (`GET /api/v1/config/`) |
| `BRAND_LOGO_URL` | empty | logo URL (empty = the UI default) |
| `BRAND_COLOR` | `#4F46E5` | primary color, hex |
| `BRAND_CURRENCY` | `BRL` | ISO 4217 currency |
| `BRAND_DEFAULT_LOCALE` | `pt-BR` | locale suggested to the UI (`pt-BR`, `en`, or `es`) |
| `BRAND_LOGIN_FOOTER` | empty | short text in the login footer |
| `EMAIL_HOST`/`EMAIL_PORT` | empty / `587` | fallback SMTP, used until Settings › Email is enabled (empty = console) |
| `EMAIL_HOST_USER`/`EMAIL_HOST_PASSWORD` | empty | fallback SMTP credentials |
| `EMAIL_USE_TLS`/`EMAIL_USE_SSL` | `1` / `0` | STARTTLS (587) or implicit SSL (465) |
| `EMAIL_TIMEOUT` | `10` | SMTP timeout, in seconds |
| `DEFAULT_FROM_EMAIL` | `simple-crm <no-reply@localhost>` | fallback SMTP sender |
| `EMAIL_ENCRYPTION_KEY` | empty | key used to encrypt the SMTP password stored in the database (empty = derived from `DJANGO_SECRET_KEY`) |
| `MAILPIT_UI_PORT` | `8025` | Mailpit web UI port (`mail` profile) |
| `CRM_STALE_DAYS` | `14` | days without updates before the UI marks an open deal as stale (`/api/v1/config/`) |
| `PUBLIC_LEADS_ENABLED` | `0` | enables `POST /api/v1/public/leads/` and campaign visit tracking (no login) |
| `PUBLIC_THROTTLE_RATE` | `20/min` | per-IP rate limit on public endpoints |
| `API_NUM_PROXIES` | `0` | proxies in front of Django that add `X-Forwarded-For` (behind the frontend nginx: `1`) |
| `CAMPAIGN_VISIT_SALT` | empty | salt for the visit hash (empty = derived from `DJANGO_SECRET_KEY`) |
| `CACHE_DIR` | temp directory | file cache (per-IP rate-limit counters, shared among workers in the same container) |

## Email

Outbound mail is configured under **Settings › Email** in the UI (Configurator role), or through the API (`GET`/`PUT /api/v1/settings/email/`): host, port, security (none, STARTTLS, or SSL), username, password, from address and from name, plus a "Send test email" button (`POST /api/v1/settings/email/test/`) that shows a translated server error when something goes wrong.

- The password is encrypted in the database (Fernet, keyed by `EMAIL_ENCRYPTION_KEY` or `DJANGO_SECRET_KEY`) and is never returned by the API or the UI: you only see whether one is set. A blank value keeps the current password. If you rotate the key, enter the password again.
- Precedence: the settings in the UI (when **Enabled**) → `EMAIL_*` variables in `.env` → console (messages only show up in the `web` log).
- Resend, Amazon SES, Mailgun, Brevo, and similar providers work over their SMTP, with the host, port, and credential (usually an API key) they give you.
- In code, every send goes through `crm.mailer.send_mail(subject, message, to, html_message=None)`. Automatic notices (email or password changes, and so on) are not wired up yet.

### Testing with Mailpit

Compose includes a test SMTP server with a web inbox, behind an optional profile:

```bash
docker compose --profile mail up -d mailpit
```

In Settings › Email: **Enabled**, host `mailpit`, port `1025`, security **None**, any username/password (Mailpit accepts anything), and a from address. Send the test email and open http://localhost:8025 (port from `MAILPIT_UI_PORT`).

## Roles and permissions

Access is controlled by **four custom Django permissions** (`crm.role_*`), each attached to a group that `migrate` creates or updates:

| Role | Permission | What it unlocks |
|---|---|---|
| **Seller** | `crm.role_seller` | create, edit, and move deals, win/lose, reopen, and notes |
| **Supervisor** | `crm.role_supervisor` | see and assign every deal; reports, CSV, dashboard, and `GET /api/v1/deals/export/` |
| **Configurator** | `crm.role_configurator` | see and assign every deal; pipelines, stages, the pipeline form, tags, sources, campaigns, webhooks, and email |
| **Developer** | `crm.role_developer` | see and assign every deal; **token** API access (integrations, including inbound) and the user's own token (`/api/v1/me/token/`) |

| Group | Roles |
|---|---|
| Vendedores (Sellers) | Seller |
| Supervisores (Supervisors) | Seller + Supervisor |
| Configuradores (Configurators) | Seller + Configurator |
| Desenvolvedores (Developers) | Seller + Developer |

- **Every new user is added to Vendedores** automatically. Existing users were also placed in that group when the roles landed.
- Roles stack: put a user in more than one group (for example Supervisores + Configuradores). To grant access, use `/admin/` › Users › Groups.
- A **superuser** has everything.
- **Supervisor, Configurator, and Developer see every deal; a seller-only user sees only the deals they own**, in the UI and in the API. Another person's deal returns 404. On create, a seller-only user's owner is always themselves; the other three roles can assign any user. Contacts remain shared.
- Without the role, the API returns **403** (the UI hides the link or button). Users who are not Sellers can still open the kanban and deals in read-only mode.
- **Legacy group migration:** the old `Gestores` group (from an earlier version, based on `change_*`) is removed during `migrate`, and its members are moved to **Configuradores**.

**API:** there are two authentication methods, with different rules:

- **Token** (`Authorization: Token ...`, integrations): only works for users with the **Developer** role; every route returns 403 otherwise. An integration user (for example the one used by simple-whatsapp-api) must be in Desenvolvedores.
- **Session** (the React UI, signed in through the browser): Developer is not required; each route uses the user's roles.

In both cases: reading catalogs only requires a logged-in user, and reading deals follows the scope above (seller-only users see their own deals; a token already requires Developer, so integrations see everything). Writes to deals, contacts, and activities require Seller; writes to pipelines, stages, the form, tags, sources, and everything about webhooks and email settings require Configurator; reports and CSV require Supervisor; the user's own token (`/api/v1/me/token/`) requires Developer. `POST /api/v1/inbound/messages/` always requires Developer. Each developer can create or revoke their own token in the UI (`POST`/`DELETE /api/v1/me/token/`).

## Profile

In the UI profile (API `/api/v1/me/...`), any signed-in user can change:

- **first and last name**;
- **photo**: JPEG, PNG, or WebP up to `AVATAR_MAX_MB` (default 2 MB). The file is checked with Pillow (changing the extension is not enough). Photos live in `/app/media`, on the `media` Compose volume, and are served by the app at `/media/...`;
- **email**: requires the current password;
- **password**: requires the current password and goes through Django's password validators. The session stays active after the change.

A wrong current password shows "Incorrect current password." and nothing is changed. (The exact wording follows the request's `Accept-Language`.)

## Pipelines, stages, winning and losing

Under **Settings › Pipelines and stages**:

- create pipelines and add stages (name, color, *allow win*, *allow loss*);
- reorder with ↑/↓, edit, or delete. A stage can be deleted only if it has no deals (in any status); a pipeline, only if it has no deals.

On a deal, **Win** and **Lose** appear according to the current stage. Winning requires the pipeline form to be complete; losing requires a reason (the form is not required on a loss). Won or lost deals leave the kanban and remain in reports; they can be reopened from the modal.

Databases created before this design had "Ganho"/"Perdido" stages. Migration `0003_outcome_stages_to_status` converts deals on those stages to the matching status (with a close date), moves them to the last open stage in the pipeline, deletes the outcome stages, and marks the last stage as *allow win* and every stage as *allow loss*.

## Pipeline form

Under **Settings › Pipeline form** in the UI (or `/api/v1/form-fields/`), add fields with a label, a type (text, number, date, select with one option per line, yes/no), and whether they are required. Each field gets a **key** derived from the label (for example `plano_de_interesse`), which does not change if you rename the field.

- If a required field is missing, the deal is not saved and a kanban move is rejected with a message that names what is missing.
- **In the API:** answers go in `form_data` as `{"key": value}`. Dates use `YYYY-MM-DD`, yes/no values are `true`/`false`, and numbers may be sent as a number or as text. A `PATCH` with `form_data` merges into the existing answers. Errors come back as `{"form_data": {"key": ["message"]}}` (HTTP 400). Each pipeline's schema is in `form_fields` on `GET /api/v1/pipelines/{id}/`.

Answers for removed fields stay on the deal, but they are left out of the CSV.

## Reports and CSV

**Reports** (top menu) lists deals with filters for status (open, won, lost), pipeline, stage, tag, source, and a date range (by created or closed date), plus totals for sale and recurring value. Clicking a deal opens the modal.

**Export CSV** downloads every deal in the current filter (no row cap), UTF-8 with BOM, `;` as the separator (opens cleanly in Excel in pt-BR), comma as the decimal mark, and Portuguese headers: ID, Título, Funil, Etapa, Status, Contato, Empresa, Telefone principal, E-mail principal, Origem, Tags, Valor da venda, Valor recorrente (mensal), Responsável, Criado em, Fechado em, Motivo da perda, plus one column per pipeline form field.

The same CSV is available from the API at `GET /api/v1/deals/export/`, with the parameters `status` (`open`/`won`/`lost`), `pipeline`, `stage`, `tag` (name), `source` (id or name), `date_field` (`created`/`closed`), `date_from` and `date_to` (`YYYY-MM-DD`), plus `campaign` (code), `team` (supervisor id: that user and anyone who has them as their direct supervisor), `ordering`, and `ids=1,2,3` (only the selected deals).

The API also exposes a dashboard at `GET /api/v1/dashboard/` (Supervisor role): period KPIs against the previous period, a daily/weekly series, and breakdowns by owner, source, and campaign. Details are in `docs/frontend-contract.md`.

## Campaigns and public lead capture

Campaigns (`/api/v1/campaigns/`, managed by the Configurator role; `/admin/` also works) are attribution codes: a deal can have a campaign, and reports, CSV, and the dashboard can filter or break down by it. There is no discount or checkout.

Landing pages can use two unauthenticated endpoints, **off by default** (`PUBLIC_LEADS_ENABLED=1` to turn them on):

- `POST /api/v1/public/campaigns/<code>/visit/` counts one visit per IP per day. The IP is not stored: only a salted SHA-256 hash (`CAMPAIGN_VISIT_SALT`) is kept.
- `POST /api/v1/public/leads/` (`name`, `phone` or `email`, `message`, `campaign`) creates the contact and the deal in the first stage of the first pipeline, with the campaign's owner and source. It honors active/period/`max_uses` (with a database lock) and includes a honeypot (`website`).

Both are rate-limited per IP (`PUBLIC_THROTTLE_RATE`). Counters live in a file cache (`CACHE_DIR`, defaulting to the temp directory), shared among gunicorn workers in the same container; if you run several `web` replicas, each one counts on its own. Behind a proxy, set `API_NUM_PROXIES`.

Each user can have a direct **supervisor** (`PATCH /api/v1/users/<id>/`, Configurator role). That is used by the `team` filter on reports and the dashboard; it does not change permissions.

## API

API error messages follow the `Accept-Language` header (`pt-BR`, `en`, or `es`; anything else falls back to pt-BR). Translations live in `locale/` (msgid in pt-BR). After changing a message, run `python manage.py makemessages -l en -l es --ignore=frontend --ignore=tests --no-location`, translate, and `python manage.py compilemessages` (the `.mo` files are in the repository because the image does not include gettext).

Integrations use the `Authorization: Token <token>` header (Developer role); the React UI uses a session and CSRF (see [Roles and permissions](#roles-and-permissions)). Interactive docs (Swagger UI) are at `/api/docs/` and the OpenAPI schema is at `/api/schema/`. Both are public (no login; Swagger loads assets from the jsDelivr CDN). The UI reads the path from `api_docs_url` on `GET /api/v1/config/`. The full front-end contract, with request/response and error examples, is in [`docs/frontend-contract.md`](docs/frontend-contract.md).

| Resource | Route | Filters |
|---|---|---|
| Contacts | `/api/v1/contacts/` | `tag`, `phone`, `search` |
| Deals | `/api/v1/deals/` | `tag`, `pipeline`, `stage`, `contact`, `status`, `source`, `campaign`, `search` |
| Deal notes | `/api/v1/deals/{id}/notes/` (+ `{note_id}/` to delete) | |
| Move a deal | `POST /api/v1/deals/{id}/move/` | |
| Win / lose / reopen | `POST /api/v1/deals/{id}/win/`, `lose/` (`{"reason": "..."}`), `reopen/` | |
| Export CSV | `GET /api/v1/deals/export/` | see [Reports and CSV](#reports-and-csv) |
| Pipelines (with stages and form) | `/api/v1/pipelines/` | |
| Stages | `/api/v1/stages/` | `pipeline` |
| Tags | `/api/v1/tags/` | |
| Sources | `/api/v1/sources/` | |
| Pipeline form | `/api/v1/form-fields/` | `pipeline` |
| Activities | `/api/v1/activities/` (list, retrieve, create) | `contact`, `deal` |
| Report (paginated, with totals) | `GET /api/v1/reports/deals/` | same as the CSV |
| Dashboard | `GET /api/v1/dashboard/` | `from`, `to`, `pipeline`, `team` |
| Campaigns | `/api/v1/campaigns/` | |
| Visit and lead (public) | `POST /api/v1/public/campaigns/{code}/visit/`, `POST /api/v1/public/leads/` | |
| Webhooks and deliveries | `/api/v1/webhooks/`, `/api/v1/webhook-deliveries/` (+ `{id}/resend/`) | `endpoint`, `success` |
| Users (owner, supervisor) | `GET /api/v1/users/`, `PATCH /api/v1/users/{id}/` | |
| App branding and `api_docs_url` (public) | `GET /api/v1/config/` | |
| Front-end session | `GET auth/csrf/`, `POST auth/login/`, `POST auth/logout/` | |
| Current user and profile | `/api/v1/me/` (GET/PATCH), `me/avatar/`, `me/email/`, `me/password/`, `me/token/`, `me/saved-views/` | |
| Inbound messages | `POST /api/v1/inbound/messages/` | |

Tags and source are sent by name; a name that does not exist yet is created on the fly. `status`, `closed_at`, and `lost_reason` are read-only: use `win/`, `lose/`, and `reopen/`.

```bash
export CRM=http://localhost:8100
export TOKEN=your-token

# Create a deal with source, values, and pipeline form answers
curl -s -X POST $CRM/api/v1/deals/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" \
  -d '{"title": "Plano 500 mega", "stage": 1, "source": "Instagram",
       "phone": "+5511999990000", "email": "maria@example.com",
       "value": "150.00", "recurring_value": "99.90", "tags": ["quente"],
       "form_data": {"plano_de_interesse": "500 mega"}}'

# Move to another stage (creates an activity and a deal.stage_changed webhook)
curl -s -X POST $CRM/api/v1/deals/1/move/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" -d '{"stage": 3}'

# Mark as lost
curl -s -X POST $CRM/api/v1/deals/1/lose/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" -d '{"reason": "Sem cobertura"}'

# Export wins for a source as CSV
curl -s "$CRM/api/v1/deals/export/?status=won&source=Instagram" -H "Authorization: Token $TOKEN" -o won.csv
```

A `PATCH` that changes `stage` has the same effect as `move/`.

## Outbound webhooks

Register endpoints under **Settings › Webhooks** (or in the admin): URL, subscribed events, and a secret (generated automatically). Available events:

| Event | When |
|---|---|
| `contact.created` | a contact is created (API, UI, admin, or inbound message) |
| `deal.created` | a deal is created |
| `deal.stage_changed` | a deal moved to another stage |
| `deal.won` | a deal is marked as won |
| `deal.lost` | a deal is marked as lost |
| `tag.added` | a tag is added to a contact or a deal |

Each event is a `POST` with JSON:

```json
{
  "id": "6b1f0c1e-...",
  "event": "deal.stage_changed",
  "created_at": "2026-11-21T12:50:00.000000+00:00",
  "data": {
    "deal": {"id": 1, "title": "Plano 500 mega", "status": "open", "value": "150.00",
             "recurring_value": "99.90", "source": "Instagram", "phone": "+5511999990000",
             "email": "maria@example.com", "form_data": {"plano_de_interesse": "500 mega"}, "...": "..."},
    "from_stage": {"id": 1, "name": "Novo", "allows_won": false, "allows_lost": true},
    "to_stage": {"id": 3, "name": "Proposta", "allows_won": true, "allows_lost": true}
  }
}
```

Headers sent:

- `X-SimpleCRM-Event`: event name
- `X-SimpleCRM-Delivery`: delivery ID (the same across retries)
- `X-SimpleCRM-Signature`: `sha256=<hex>`, HMAC-SHA256 of the raw body with the endpoint secret

The payload `id` is also reused on retries: use it to ignore duplicates.

### Queue, retries, and resend

After the database commit, each event becomes a **delivery** row for every subscribed endpoint. The Compose `worker` service sends pending deliveries every 2 seconds. Any non-2xx response (or a network/timeout error) reschedules the delivery with increasing delays: 30 s, 1 min, 2 min, 4 min, 8 min, … up to `WEBHOOK_MAX_ATTEMPTS` attempts in total; after that the delivery is marked **failed**. Because the queue lives in the database, nothing is lost if the process restarts.

**Settings › Webhooks** lists recent deliveries (state, attempts, HTTP status, response, and next attempt) and a **Resend** button for deliveries that did not succeed (Configurator role). To process the queue once, without the worker: `docker compose exec web python manage.py webhook_worker --once`.

### Verifying the signature

Python:

```python
import hashlib, hmac

def valid_signature(secret: str, body: bytes, header: str) -> bool:
    expected = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header or "")
```

Node.js:

```js
const crypto = require("crypto");
function validSignature(secret, rawBody, header) {
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return header && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(header));
}
```

Always compute the signature over the **raw body** as received, before parsing the JSON.

## Inbound messages

`POST /api/v1/inbound/messages/` (with a token) accepts messages from other systems:

```json
{
  "channel": "whatsapp",
  "from": "+5511999990000",
  "name": "Maria Exemplo",
  "text": "Olá, quero saber dos planos",
  "external_id": "wamid.HBgM...",
  "timestamp": "2026-11-17T10:00:00-03:00"
}
```

| Field | Required | Notes |
|---|---|---|
| `from` | yes | phone number, normalized to E.164 |
| `channel` | no | defaults to `whatsapp` |
| `name` | no | used only when the contact is new |
| `text` | no | message text |
| `external_id` | no | message ID in the source system; provides idempotency |
| `timestamp` | no | stored on the activity payload |

The CRM looks up the contact by phone (and creates one if needed) and records a `message_in` activity with the original payload. Responses:

- `201` with `{"activity_id", "contact_id", "created": true, "contact_created": ...}` the first time;
- `200` with `"created": false` when the same `channel` + `external_id` was already received (safe to retry).

## Contract with simple-whatsapp-api

`simple-whatsapp-api` will be a separate project. The intended contract is:

**WhatsApp → CRM (already implemented):** when a message arrives, simple-whatsapp-api `POST`s `/api/v1/inbound/messages/` with `Authorization: Token <token of an integration user>` and the payload above, using the WhatsApp message ID as `external_id`. Retries after a timeout do not create duplicates.

**CRM → WhatsApp (planned, not implemented yet):** the CRM would call the simple-whatsapp-api send API, for example:

```http
POST {SIMPLE_WHATSAPP_API_URL}/messages
Authorization: Bearer {SIMPLE_WHATSAPP_API_TOKEN}
Content-Type: application/json

{"to": "+5511999990000", "text": "Olá! Segue a proposta.", "client_ref": "crm-activity-123"}
```

and record a `message_out` activity with the ID that comes back. Status updates (delivered/read) would return through a webhook from simple-whatsapp-api. Until that exists, another system can record outbound messages with `POST /api/v1/activities/` and `"kind": "message_out"`.

You can also react to CRM events: for example, subscribe to `deal.stage_changed` and send an automatic message when a deal reaches *Proposta*.

## Tests

Backend tests run in their own container (the `test` image, with pytest) against the Compose Postgres:

```bash
docker compose --profile test run --rm test
```

Frontend tests (Vitest) run during the `frontend` image build and with `npm test` in `frontend/`.

They cover the four roles (allowed and denied, plus the default Seller group), token and session API access (CSRF login, `/me`, profile, settings, reports), the profile (correct/incorrect current password for email and password, photo upload), deal scope by role, win/loss per stage, the old-stage migration, required form fields, reports/CSV with filters, Django routes (root → UI, legacy screens → 404), the webhook queue and retries, and email settings (encrypted write-only password, `.env` fallback, translated SMTP errors).
GitHub Actions (`.github/workflows/ci.yml`) runs the same tests against a Postgres service on every push and pull request.

## Known limitations

- Contacts are shared among all sellers; tokens have no scope of their own (they inherit the rules of the token's owner).
- Contacts are still created and edited in the admin or through the API.
- The CRM cannot send messages yet (only the contract above is documented).
- Email: connection and a test send only; no automatic notices are sent yet.
- Cards have no manual order within a stage.

## Roadmap

- Scoped tokens; a team-scoped view for supervisors (today a Supervisor sees everything).
- Contact create/edit in the UI; contact CSV import/export.
- Outbound integration with simple-whatsapp-api (reply from the deal, with delivery status).
- Dated tasks and reminders; manual card ordering.
- A dashboard for conversion and value per pipeline stage.
- A published image, versioned releases, and a deploy guide with a reverse proxy and HTTPS.

## License

[GNU AGPL-3.0](LICENSE) (`AGPL-3.0-only`) · Copyright (C) 2026 Lucas Vieira

You may use, study, modify, and redistribute simple-crm under the terms of the AGPL-3.0. If you let other people use a modified version over a network (for example as SaaS), you must make the source code of that version available to them under the same license.
