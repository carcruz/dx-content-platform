# Knowledge Hub: headless CMS and digital content platform

A headless content platform where editors manage **Knowledge Content** (articles, news,
events, policies, guidance and reports) centrally in Drupal, and any number of websites
and apps consume it through one versioned API. A Next.js frontend, built on the
EMBL-EBI Visual Framework, lets people search, filter and read content, and lets
editors create and edit it. Prometheus and Grafana watch the whole stack.

- **Server-side access control.** Public, restricted and draft content are enforced in Drupal
  with node access grants, for every channel. The frontend only reflects what the server decides.
- **One public API, `/api/v1`.** Versioned, documented with OpenAPI 3.1, with one error shape.
  Drupal JSON:API stays internal.
- **Starts from a clean clone in one command.** Drupal installs from exported config with
  24 sample items and three test users.
- **Spec-driven and test-first.** Every requirement has an ID, and every acceptance criterion
  is proven by a test that names it.

**Documentation site:** https://carcruz.github.io/dx-content-platform/ (the contents of `docs/`,
built with VitePress). Start with *At a glance* for a one-page summary of the architecture and
decisions, then read the guides. Preview it locally: `npm ci --prefix docs && npm --prefix docs run dev`.

![Content listing](docs/screenshots/s09-listing.png)

## Contents
1. [Architecture](#architecture)
2. [Technology stack and prerequisites](#technology-stack-and-prerequisites)
3. [Quick start](#quick-start)
4. [Environment variables](#environment-variables)
5. [Database initialisation and CMS configuration](#database-initialisation-and-cms-configuration)
6. [Sample content and test users](#sample-content-and-test-users)
7. [URLs](#urls)
8. [API](#api)
9. [Testing](#testing)
10. [CI/CD](#cicd)
11. [Monitoring and troubleshooting](#monitoring-and-troubleshooting)
12. [Security notes](#security-notes)
13. [Limitations and next steps](#limitations-and-next-steps)
14. [Further documentation](#further-documentation)

## Architecture

```
Browser ──cookie──► Next.js (pages + /api/v1 BFF) ──user's OAuth token──► Drupal 11 (JSON:API) ──► MariaDB
Other apps ──bearer token──► /api/v1                                         ▲
CMS admin ──────────────────────────────────────────────────── /user/login ─┘
Prometheus ◄── frontend /api/metrics, blackbox probes, cAdvisor, mysqld-exporter ──► Grafana
```

- **Drupal 11 (headless):** content model, taxonomy, editorial workflow, roles and
  OAuth, all as exported config. A custom module, `knowledge_access`, writes node access
  grants from the Access level field, so restricted and draft content are protected in
  JSON:API, views and entity queries alike.
- **Next.js (frontend + backend-for-frontend):** renders pages on the server and exposes the
  public `/api/v1`. It keeps OAuth tokens on the server (the browser holds only an
  encrypted httpOnly cookie) and calls Drupal with the user's own token, so Drupal makes
  every access decision.
- **Monitoring:** Prometheus scrapes application metrics, container metrics, MariaDB
  metrics and synthetic probes of real user paths. Grafana ships with three provisioned
  dashboards and six alert rules.

Diagrams (context, containers, where access is decided, the authenticated write flow):
[docs/architecture.md](docs/architecture.md). Every significant choice, with its
trade-offs: [docs/decisions.md](docs/decisions.md).

## Technology stack and prerequisites

| Layer | Technology |
|---|---|
| CMS | Drupal 11.4 (headless), JSON:API, Content Moderation, Simple OAuth, custom modules `knowledge_access`, `knowledge_hub`, `platform_health` |
| Frontend and API | Next.js 16 (React 19, TypeScript strict), EMBL-EBI Visual Framework 2, zod |
| Database | MariaDB 11.4 LTS |
| Monitoring | Prometheus, Grafana, blackbox-exporter, cAdvisor, mysqld-exporter |
| Tests | Vitest, Testing Library, Playwright + axe-core, PHPUnit (kernel), promtool |
| CI/CD | GitHub Actions (GHCR), Trivy, hadolint, actionlint |

Exact versions of every image and package: [docs/versions.md](docs/versions.md).

**Prerequisites:**
- Docker Engine with Compose v2, with at least 4 CPUs and 8 GB RAM available to containers.
- Free ports 3000, 3001, 8080 and 9090 (they can be changed in `.env`).
- For running the tests only: GNU Make and Node.js 24.

Nothing else: no PHP or Composer on the host, and no cloud services.

## Quick start

```bash
git clone https://github.com/carcruz/dx-content-platform.git
cd dx-content-platform
cp .env.example .env
docker compose up --build -d --wait
```

The first build takes a few minutes (images are built from source). `--wait` returns once
every service is healthy. On first start Drupal installs itself from config and loads the
sample content in about 15 seconds.

To check that everything is up, including monitoring:

```bash
make smoke
```

Then open http://localhost:3000. To stop: `docker compose down`. To start again from
nothing: `make reset` (deletes all volumes).

**Running the published images instead of building:** set `IMAGE_TAG=main` (or a release
tag) in `.env`, then `docker compose pull && docker compose up -d --wait`. The images are
in the repository's private GHCR packages, so this needs `docker login ghcr.io`.

## Environment variables

All variables live in `.env`, created from [`.env.example`](.env.example). Every default
is a local-only value, safe to commit, and must be replaced anywhere else.

| Variable | Purpose | Default |
|---|---|---|
| `IMAGE_TAG`, `IMAGE_REGISTRY` | Tag and registry of the `cms` and `frontend` images | `local`, `ghcr.io/carcruz/dx-content-platform` |
| `COMPOSE_PROJECT_NAME` | Compose project; change it to run a second stack side by side | `dx-content-platform` |
| `FRONTEND_PORT`, `GRAFANA_PORT`, `CMS_PORT`, `PROMETHEUS_PORT` | Host ports | `3000`, `3001`, `8080`, `9090` |
| `MARIADB_DATABASE`, `MARIADB_USER`, `MARIADB_PASSWORD`, `MARIADB_ROOT_PASSWORD` | Database | `drupal`, `drupal`, local values |
| `MYSQLD_EXPORTER_PASSWORD` | Read-only DB user for the MariaDB exporter | local value |
| `DRUPAL_HASH_SALT`, `DRUPAL_SITE_NAME` | Drupal site settings | local value, `Knowledge Hub` |
| `DRUPAL_ADMIN_PASSWORD`, `DRUPAL_EDITOR_PASSWORD`, `DRUPAL_READER_PASSWORD` | Test users' passwords, applied on every start | local values |
| `CMS_PUBLIC_URL` | CMS URL as seen from the browser | `http://localhost:8080` |
| `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET` | OAuth client used by the frontend BFF | `frontend-bff`, local value |
| `OAUTH_OTHER_CLIENT_ID`, `OAUTH_OTHER_CLIENT_SECRET` | Second OAuth client, standing in for another channel | `other-channel`, local value |
| `CMS_INTERNAL_URL` | CMS URL inside the Docker network | `http://cms:8080` |
| `FRONTEND_PUBLIC_URL` | Frontend URL; also the only accepted `Origin` for cookie-authenticated writes | `http://localhost:3000` |
| `SESSION_SECRET` | Key for the encrypted session cookie (32+ characters) | local value |
| `API_MOCK` | `1` serves content from the seed file instead of Drupal (frontend development only) | `0` |
| `GRAFANA_ADMIN_USER`, `GRAFANA_ADMIN_PASSWORD` | Grafana admin | `admin`, local value |

## Database initialisation and CMS configuration

No manual steps. The `cms` container's entrypoint, `cms/docker/init.sh`, does everything
and is idempotent:

1. Waits for MariaDB.
2. **First start (empty database):** `drush site:install --existing-config` installs Drupal
   from `cms/config/sync` (content type, fields, taxonomies, workflow, roles, permissions,
   JSON:API and OAuth settings), generates the OAuth keys into the `cms-keys` volume, loads
   the seed content and rebuilds node access.
3. **Later starts:** `drush deploy` (database updates, config import, cache rebuild).
4. **Every start:** applies the test users' passwords and the two OAuth clients from `.env`.

MariaDB itself is initialised by the official image. A script in
`monitoring/mariadb/initdb/` adds a read-only user for the metrics exporter.

To export CMS config after changing it in the admin UI:
`docker compose exec cms drush config:export -y`, then copy the files from the container
into `cms/config/sync` and commit them.

## Sample content and test users

24 Knowledge Content items with fixed UUIDs (`cms/scripts/seed/content.json`), 4 in each of
6 categories (Research, News, Events, Policy, Guidance, Reports), with images, PDFs, tags and
several content owners.

| | Published | Draft |
|---|---|---|
| Public | 12 | 3 |
| Restricted | 6 | 3 |

| User | Role | Password | Can |
|---|---|---|---|
| (none) | Anonymous | | Read the 12 public published items |
| `reader` | Authenticated reader | `reader-local-only` | Also read the 6 restricted published items |
| `editor` | Content editor | `editor-local-only` | Also see drafts; create, edit and publish content |
| `admin` | Administrator | `admin-local-only` | Everything, in the CMS only (the frontend refuses admin logins) |

Try the keyword **genome**: 3 results anonymously, 4 as a reader.

## URLs

| What | URL | Sign in with |
|---|---|---|
| Frontend | http://localhost:3000 | `reader` or `editor` at `/login` |
| Editor dashboard | http://localhost:3000/editor | `editor` |
| API | http://localhost:3000/api/v1 | none, cookie or bearer token |
| API reference | http://localhost:3000/api-docs | |
| OpenAPI document | http://localhost:3000/api/v1/openapi.json | |
| CMS administration | http://localhost:8080/user/login | `admin` |
| Grafana | http://localhost:3001 | `admin` / `grafana-local-only` |
| Prometheus | http://localhost:9090 (alerts: `/alerts`) | |
| Health | http://localhost:3000/api/health, http://localhost:8080/health | |

## API

The full contract is [docs/openapi.yaml](docs/openapi.yaml), also served at
`/api/v1/openapi.json` and rendered as a readable reference at `/api-docs`.

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/knowledge` | anyone | List, search (`q`), filter (`category`, `tag`, `accessLevel`), sort, paginate (`page`, `pageSize` ≤ 50). Editors can pass `status=draft\|any` |
| GET | `/knowledge/{id}` | anyone | Detail |
| POST | `/knowledge` | editor | Create |
| PATCH | `/knowledge/{id}` | editor | Partial update |
| POST | `/uploads/images`, `/uploads/documents` | editor | Upload a featured image (JPEG/PNG/WebP, ≤ 5 MB) or PDF (≤ 10 MB) |
| GET | `/files/{id}` | per item | Download a supporting PDF, if the caller may see the item |
| GET | `/categories`, `/tags` | anyone | Taxonomy terms |
| POST | `/auth/login`, `/auth/logout`; GET `/auth/me` | browsers | Cookie session |

**Examples** (copy and paste against the running stack):

```bash
API=http://localhost:3000/api/v1

# Search anonymously
curl -s "$API/knowledge?q=genome&pageSize=5" | jq '.meta, [.data[].title]'

# A restricted item is 401 anonymously...
curl -s -o /dev/null -w '%{http_code}\n' $API/knowledge/4079f8b3-2c8d-58f2-8c57-1ae6ffdae0e2

# ...and 200 for a signed-in reader (browser-style cookie session; Origin is required)
curl -s -c /tmp/kh.jar -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json' \
  -d '{"username":"reader","password":"reader-local-only"}' $API/auth/login
curl -s -b /tmp/kh.jar $API/knowledge/4079f8b3-2c8d-58f2-8c57-1ae6ffdae0e2 | jq '.data.title'

# Another channel: get a token from the CMS with its own OAuth client, then call /api/v1
TOKEN=$(curl -s -d grant_type=password -d client_id=other-channel -d client_secret=other-secret-local-only \
  -d username=editor -d password=editor-local-only http://localhost:8080/oauth/token | jq -r .access_token)
curl -s -H "Authorization: Bearer $TOKEN" "$API/knowledge?status=any&pageSize=1" | jq '.meta.total'

# Create a draft as the editor
CATEGORY=$(curl -s $API/categories | jq -r '.data[0].id')
curl -s -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{
  \"title\": \"My first item\", \"summary\": \"Short summary\", \"body\": \"<p>Body</p>\",
  \"categoryId\": \"$CATEGORY\", \"contentOwner\": \"Docs Team\", \"publishedAt\": \"2026-12-10\",
  \"accessLevel\": \"public\", \"status\": \"draft\" }" $API/knowledge | jq '.data.id'

# Errors always have one shape
curl -s "$API/knowledge?pageSize=99" | jq
# {"error":{"status":400,"code":"bad_request","message":"Invalid query parameters",
#   "details":[{"field":"pageSize","message":"Must be at most 50"}]}}
```

**Status codes:** 400 bad request, 401 not signed in or wrong credentials, 403 not allowed
(including a foreign `Origin` on cookie writes, and admins on the frontend), 404 not found
(drafts are 404 to non-editors), 413 file too large, 415 wrong type, 422 validation failed
(with per-field `details`), 503 CMS unavailable.

**Versioning:** the major version is in the path. Additive changes stay in v1. A breaking
change ships as `/api/v2`, with `Deprecation` and `Sunset` headers on v1.

## Testing

Tests are organised in layers (see [docs/specs/testing-strategy.md](docs/specs/testing-strategy.md)).
Every acceptance criterion in [docs/specs](docs/specs/README.md) has a test whose name carries
its ID (for example `[AC-S05-01]`), so `grep -r AC-S05-01` finds the requirement and its proof.

| Layer | What | Command |
|---|---|---|
| Static | tsc, ESLint, Prettier, hadolint, actionlint, promtool, pinned images, no secrets, dashboard lint | `make lint` |
| Unit and component | Mappers, schemas, session, metrics, UI components (Vitest) | `make test-unit` |
| Contract | Every `/api/v1` response validated against `docs/openapi.yaml` | part of `make test-integration` |
| Integration | The access matrix (anonymous, reader, editor × public, restricted, draft), through `/api/v1` and directly against Drupal; auth; writes; CMS install; observability | `make test-integration` |
| End-to-end | Browse, search, sign in, create and edit with an image, unpublish, sign out, keyboard only; axe accessibility checks on every page | `make test-e2e` (runs in the pinned Playwright image) |
| Drupal | Kernel tests for the grant logic, phpcs (Drupal standards) | part of `make test-integration` (`cms-static`) |
| Smoke | Health, Prometheus targets, probes, Grafana dashboards | `make smoke` |

```bash
cd tests && npm ci && cd ..     # once
cd frontend && npm ci && cd ..  # once
make test                       # clean reset + lint + unit + integration + E2E + smoke
```

Stack suites need a running stack (`docker compose up -d --wait`). Playwright reports
and traces land in `tests/playwright-report/` and `tests/test-results/`.

## CI/CD

One repository, one pipeline per component, one image per component
([D18](docs/decisions.md)).

**GitHub Actions** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)), on every pull
request and push to `main`:

1. **changes:** path filters decide which components changed.
2. **lint:** repository checks (pinned images, secrets, traceability, actionlint, hadolint, promtool).
3. **Per component** (`_component.yml`, only if that component changed): lint, unit tests,
   image build with layer cache, Trivy scan of the image and the lockfiles (fails on fixable
   CRITICAL/HIGH).
4. **stack** (`_stack.yml`): starts the full stack from `.env.example` exactly as a reviewer
   would, then runs integration, E2E and smoke. Logs and Playwright traces are uploaded on failure.
5. **publish** (`_publish.yml`, `main` and `v*` tags only, after the stack passed): pushes
   `ghcr.io/carcruz/dx-content-platform/{cms,frontend}` tagged `sha-…`, `main` and the version,
   with SBOM and provenance.
6. **ci-ok:** the single required status check. It passes when every job passed or was
   correctly skipped.

Actions are pinned by commit SHA and jobs get least-privilege tokens.

**Deployment:** releases are images in the registry. A host with Docker runs them with
`IMAGE_TAG=<version> docker compose pull && docker compose up -d --wait && make smoke`.
There is no hosted target, because the brief rules out paid cloud services.

**Why GitHub Actions only:** the repository lives on GitHub, so one pipeline that really
runs on every push is worth more than a second one that never could (decision D9). The
pipeline maps one-to-one onto GitLab CI (reusable workflows become `include` + `extends`,
path filters become `rules: changes:`, GHCR becomes the GitLab Container Registry).

## Monitoring and troubleshooting

Grafana (http://localhost:3001) opens on **Platform overview**:
- service up/down;
- synthetic probes of real user paths (CMS health, frontend readiness, home page, API list);
- the **access guard probe**, which requests a restricted item anonymously and expects 401;
- active alerts;
- API request and error rates.

Two more dashboards:
- **API (RED):** rate, errors and p50/p95/p99 latency per route; Drupal upstream latency and
  errors; sign-in events; content writes.
- **Containers:** CPU, memory and restarts per container; MariaDB connections and queries.

Alert rules (Prometheus, http://localhost:9090/alerts): `ServiceDown`, `ProbeFailed`,
`AccessGuardBroken` (restricted content reachable anonymously), `HighErrorRate`, `SlowApi`,
`ContainerRestarting`. There is no notification channel locally.

**Following a request:** every API response carries `X-Request-Id`, which the frontend
logs as one JSON line per request and forwards to Drupal, whose access log records it too.

```bash
curl -si http://localhost:3000/api/v1/knowledge | grep -i x-request-id
docker compose logs frontend cms | grep <request-id>
```

**Common problems:**

| Symptom | Fix |
|---|---|
| `port is already allocated` | Change `FRONTEND_PORT`, `CMS_PORT`, `GRAFANA_PORT` or `PROMETHEUS_PORT` in `.env`, keeping `FRONTEND_PUBLIC_URL` and `CMS_PUBLIC_URL` in step |
| First `up` is slow | Images build from source; later builds use the layer cache |
| A service is unhealthy | `docker compose ps`, then `docker compose logs <service>`. The CMS logs each init step |
| Content looks wrong after experiments | `make reset` reinstalls Drupal and the seed content |
| Pages show "service unavailable" | The CMS is down or still installing: check `docker compose ps cms` |
| Prometheus or Grafana unhealthy, logs say `prometheus.yml: no such file` | The repo is outside the folders Docker shares with its VM (Colima and Docker Desktop share your home folder by default). Clone it under your home folder |
| Containers killed or very slow (often on Apple Silicon with Colima or Docker Desktop) | Give Docker at least 4 CPUs and 8 GB RAM |

## Security notes

- **Access control is enforced in Drupal**, with node grants keyed on Access level and
  publication state. The BFF calls Drupal with the user's own token, never with elevated
  credentials. The access-matrix tests call Drupal directly to prove the rules hold
  without the BFF.
- **Tokens never reach the browser.** The browser holds an AES-256-GCM encrypted,
  `HttpOnly`, `SameSite=Lax` cookie. Cookie-authenticated writes must send an `Origin` that
  matches `FRONTEND_PUBLIC_URL` (CSRF protection).
- **Administrators are kept separate.** They work in the CMS only; the frontend refuses their sign-in.
- **Input is validated twice:** zod in the BFF (the same schema as the form), then Drupal
  entity validation. Body HTML is sanitised with an allowlist. Uploads are checked by
  content (magic bytes), not by extension, with size limits.
- **Supporting PDFs** are stored on Drupal's private file system and served only through
  access-checked routes.
- **No secrets in git.** `.env` is ignored, OAuth keys are generated at first start into a
  volume, and `.env.example` holds local-only values.
- **Supply chain:** exact image and package versions, lockfiles committed, actions pinned by
  SHA, Trivy on every build, non-root containers, minimal runtime images.

Known trade-offs (each recorded in [docs/decisions.md](docs/decisions.md)):
- **Password grant (D5, D24).** The frontend signs users in with the OAuth password grant,
  used only by its own server-side client. Authorization code with PKCE is the next step.
- **Featured images are public (D14).** They are served from public file storage, so a
  restricted item's image is reachable by anyone who knows its URL.
- **Logout is tracked in memory (D27).** It only holds for a single frontend instance,
  because Simple OAuth 6 has no token revocation endpoint.

## Limitations and next steps

- **Search:** move to Search API with Solr or OpenSearch for relevance ranking, facets and
  full-text body search, behind the same `/api/v1` contract (D7).
- **Sign-in:** authorization code with PKCE instead of the password grant; shared session
  revocation (for example Redis) when running several frontend instances.
- **Editorial workflow:** add a third state, or forward revisions, so a draft can sit behind
  a live version (D22).
- **Access:** per-group restricted access through extra grant realms (D11).
- **Editing:** an accessible rich-text editor (the body is a plain HTML text area today).
- **Logs:** Loki for log search in Grafana. Alert notifications.
- **Rendering edge case:** if the CMS fails between the frontend's health check and the page
  render, the page shows 500 instead of 503 (D20).

## Further documentation

| Document | What it covers |
|---|---|
| [docs/index.md](docs/index.md), [docs/guide/](docs/guide) | One-page summary, and explainers per area (access control, auth, API, frontend, observability, delivery). Published as the documentation site |
| [docs/brief.md](docs/brief.md) | The assessment brief |
| [docs/specs/README.md](docs/specs/README.md) | How the work was planned and split: work packages, waves, parallel lanes, definitions of ready and done |
| [docs/specs/requirements.md](docs/specs/requirements.md) | Every brief requirement with an ID, mapped to the spec that delivers it |
| [docs/specs/testing-strategy.md](docs/specs/testing-strategy.md) | Test layers and regression rules |
| [docs/decisions.md](docs/decisions.md) | Decision log (D1–D30) |
| [docs/architecture.md](docs/architecture.md) | Diagrams |
| [docs/openapi.yaml](docs/openapi.yaml) | API contract |
| [docs/versions.md](docs/versions.md) | Pinned versions |
| [docs/screenshots/](docs/screenshots) | Listing, detail and the Grafana overview |
