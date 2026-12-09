# How it works

This page follows a request through the system and explains where each responsibility lives.
For the container diagram, see [Architecture diagrams](../architecture.md).

## Responsibilities

| Component | Owns | Never does |
|---|---|---|
| **Drupal** (`cms`) | Content, taxonomy, workflow, users and roles, OAuth tokens, **every access decision** | Render HTML for visitors (it is headless; only the admin UI is used) |
| **Next.js** (`frontend`) | Pages, the public `/api/v1` contract, the browser session, input validation, HTML sanitising, metrics | Decide who can see what. It forwards the caller's own token and maps Drupal's answer |
| **MariaDB** (`db`) | Drupal's data | Publish a port to the host |
| **Monitoring** | Metrics, probes, dashboards, alerts | Run in the request path |

## Starting up

`docker compose up --build -d --wait` brings services up in dependency order. Each one waits
for the previous one's healthcheck:

```mermaid
flowchart LR
  db[(db healthy)] --> cms[cms: init.sh<br/>install or deploy] --> fe[frontend healthy] --> mon[probes start passing]
```

On first start, [`cms/docker/init.sh`](../../cms/docker/init.sh) installs Drupal from the
exported config in `cms/config/sync`, generates OAuth keys, creates the test users and the
two OAuth clients, loads the 24 seed items and rebuilds node access. On later starts it runs
`drush deploy` instead. Every step is idempotent, and a marker means an interrupted first
install starts over. Details: [Content model and CMS](content-model.md).

## An anonymous visitor opens the home page

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as Next.js proxy.ts
  participant R as Page (server component)
  participant D as Drupal JSON:API
  B->>P: GET /?q=genome
  P->>P: no session cookie, CMS /health ok (cached 2s)
  P->>R: render
  R->>D: GET /jsonapi/node/knowledge_content?filter… (no token)
  D->>D: node grants: anonymous holds only knowledge_public
  D-->>R: public, published items only
  R-->>B: HTML (Visual Framework), HTTP 200
```

Pages don't call `/api/v1` over HTTP. Pages and the API route handlers share the same
in-process functions ([`frontend/lib/api/knowledge.ts`](../../frontend/lib/api/knowledge.ts)),
so a page and the API always give the same answer.

If the CMS is down, `proxy.ts` answers with the "temporarily unavailable" page and a real
**503** before any rendering starts ([Frontend](frontend.md)).

## A signed-in reader opens a restricted item

1. The browser sends `kh_session`, an AES-256-GCM encrypted `HttpOnly` cookie holding the
   user's Drupal access and refresh tokens.
2. `proxy.ts` decrypts it. If the access token has expired, it refreshes it once with
   Drupal and writes the new cookie back.
3. The page calls Drupal **with the reader's own token**. Drupal sees a user holding
   `view restricted knowledge content`, so the `knowledge_restricted` grant applies.
4. Drupal returns the item and the page renders it, including a download link that goes
   through `/api/v1/files/{id}`, so the PDF access is checked too.

The same request without a session gets **401** from the API, or a "sign in to read this"
prompt on the page. See [Access control](access-control.md).

## An editor saves new content

See the sequence diagram in [Architecture diagrams](../architecture.md#authenticated-write-editor-saves-content).
In short: Origin check, then zod validation (the same schema as the browser form), then HTML
sanitising, then a JSON:API write with the editor's token. Drupal re-validates and applies
access. Its 403 and 422 answers are mapped back to the API's error shape with field-level
details.

## Another app uses the API

Another channel gets its own OAuth token from Drupal (`/oauth/token`, with its own client) and
calls `/api/v1` with `Authorization: Bearer …`. The BFF forwards the token unchanged. No
cookie means no CSRF check is needed. Examples are in the [README](../../README.md#api).

## Where to find things in the repository

| Path | What |
|---|---|
| `cms/config/sync/` | The whole Drupal configuration: content type, fields, workflow, roles, permissions, OAuth, JSON:API |
| `cms/web/modules/custom/knowledge_access/` | Node grants: the access rules |
| `cms/web/modules/custom/knowledge_hub/` | JSON:API trimming, OAuth default scopes |
| `cms/web/modules/custom/platform_health/` | `/health`, including a pre-boot database check |
| `cms/docker/init.sh`, `cms/scripts/` | Install, users, OAuth clients, seed data |
| `frontend/app/` | Pages and the `/api/v1` route handlers |
| `frontend/lib/api/` | Drupal client, mappers, schemas, error mapping, writes, uploads |
| `frontend/lib/auth/` | Session cookie, OAuth grants, login and logout |
| `frontend/proxy.ts` | Runs before every page: session refresh, editor redirect, CMS-down 503 |
| `monitoring/` | Prometheus config and alert rules, blackbox modules, Grafana dashboards |
| `tests/` | Contract, integration (access matrix) and E2E suites against the running stack |
| `docs/` | This site: decisions, specs, OpenAPI contract |
