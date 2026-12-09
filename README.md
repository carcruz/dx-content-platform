# Knowledge Hub: headless CMS and digital content platform

> **Status: in development (Wave 0 complete).** The stack starts and is monitored,
> and the test harness runs. Drupal and the Next.js app are being built against
> the specs in [`docs/specs/`](docs/specs/README.md). This README is completed by spec S13.

A headless content platform for publishing Knowledge Content (articles, news,
events, policies, guidance and reports) to multiple websites and apps.
Drupal 11 is the CMS, Next.js serves the frontend and a versioned public API
(`/api/v1`), and Prometheus and Grafana monitor the whole stack.

## Quick start

Prerequisites: Docker with Compose v2, 4 CPUs and 8 GB RAM available to containers, GNU Make, and Node 24 (for running tests only).

```bash
git clone <repository-url>
cd dx-content-platform
cp .env.example .env
docker compose up --build -d --wait
make smoke     # optional: verifies health, Prometheus targets and Grafana
```

## URLs (local)

| What | URL | Credentials |
|---|---|---|
| Frontend | http://localhost:3000 | see test users |
| CMS (admin) | http://localhost:8080/user/login | `admin` / `DRUPAL_ADMIN_PASSWORD` |
| API | http://localhost:3000/api/v1 | |
| Grafana | http://localhost:3001 | `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD` |
| Prometheus | http://localhost:9090 | |

## Test users

| User | Role | Password (from `.env.example`) |
|---|---|---|
| `reader` | Authenticated reader | `reader-local-only` |
| `editor` | Content editor | `editor-local-only` |
| `admin` | CMS administrator (CMS only) | `admin-local-only` |

Sign in on the frontend at `/login`. Readers then see restricted content; editors also get
"New content" (`/editor/new`) and an "Edit" button on every item, drafts included. The
administrator is refused by the frontend (403 `admin_use_cms`) and works in the CMS.
Other channels call `/api/v1` with a bearer token from their own OAuth client
(`OAUTH_OTHER_CLIENT_ID`); browsers get an encrypted httpOnly session cookie instead.

## Common tasks

```bash
make help        # every target
make test        # clean reset, lint, unit, stack suites, smoke
make test-stack  # contract + integration + E2E against the running stack
make reset       # destroy volumes and start again
```

## Documentation

- [Specs and delivery plan](docs/specs/README.md): work packages, acceptance criteria, agent workflow
- [Requirements traceability](docs/specs/requirements.md)
- [Testing strategy](docs/specs/testing-strategy.md)
- [Decision log](docs/decisions.md)
- [API contract (OpenAPI 3.1)](docs/openapi.yaml)
- [Pinned versions](docs/versions.md)
