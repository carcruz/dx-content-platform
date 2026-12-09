# S01: Repo, Compose, env and shared contracts

**Lane:** Integrator · **Wave:** 0 · **Depends on:** – · **Requirements:** R-CMP-01..04, R-DOC-04, R-DOC-07, R-DOC-09, R-OBS-03

## Goal
A repository skeleton and Compose file that fix every shared contract (service names, ports, env vars, health endpoints, Make targets) before parallel work starts.

## Owns
`docker-compose.yml`, `.env.example`, `.gitignore`, `.editorconfig`, `Makefile`, `scripts/`, `docs/openapi.yaml` (as contract keeper), `docs/versions.md`

## Shared contracts

### Services
| Service | Image | Internal port | Published on host | Healthcheck |
|---|---|---|---|---|
| `db` | `mariadb:<exact tag>` | 3306 | – | `healthcheck.sh --connect --innodb_initialized` |
| `cms` | built from `cms/` | 8080 | `8080` | `GET /health` |
| `frontend` | built from `frontend/` | 3000 | `3000` | `GET /api/health` |
| `prometheus` | `prom/prometheus:<tag>` | 9090 | `9090` | `GET /-/ready` |
| `grafana` | `grafana/grafana:<tag>` | 3000 | `3001` | `GET /api/health` |
| `cadvisor` | `gcr.io/cadvisor/cadvisor:<tag>` | 8080 | – | `GET /healthz` |
| `blackbox` | `prom/blackbox-exporter:<tag>` | 9115 | – | `GET /-/healthy` |
| `mysqld-exporter` | `prom/mysqld-exporter:<tag>` | 9104 | – | (none; Prometheus `up` covers it) |

Host ports are configurable in `.env` (`FRONTEND_PORT`, `GRAFANA_PORT`, `CMS_PORT`, `PROMETHEUS_PORT`, defaults as above) together with `COMPOSE_PROJECT_NAME`, so several stacks (one per git worktree) can run side by side. One user-defined network, `platform`. Named volumes: `db-data`, `cms-files-public`, `cms-files-private`, `cms-keys` (OAuth keys), `prometheus-data`, `grafana-data`.

### Environment variables (`.env.example`; every value is a safe local default)
```
# Database
MARIADB_DATABASE=drupal
MARIADB_USER=drupal
MARIADB_PASSWORD=drupal-local-only
MARIADB_ROOT_PASSWORD=root-local-only

# CMS
DRUPAL_HASH_SALT=change-me-local-only-0123456789abcdef
DRUPAL_SITE_NAME=Knowledge Hub
DRUPAL_ADMIN_PASSWORD=admin-local-only
DRUPAL_EDITOR_PASSWORD=editor-local-only
DRUPAL_READER_PASSWORD=reader-local-only
CMS_PUBLIC_URL=http://localhost:8080

# OAuth client used by the frontend BFF
OAUTH_CLIENT_ID=frontend-bff
OAUTH_CLIENT_SECRET=bff-secret-local-only

# Frontend
CMS_INTERNAL_URL=http://cms:8080
FRONTEND_PUBLIC_URL=http://localhost:3000
SESSION_SECRET=at-least-32-chars-local-only-session-key

# Monitoring
GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=grafana-local-only
```
User names are fixed: `admin`, `editor`, `reader`.

### Health endpoints
- CMS `GET /health` → `200 {"status":"ok","checks":{"database":"ok"}}`, or `503` with the failing check.
- Frontend `GET /api/health` → `200 {"status":"ok"}` (liveness). `GET /api/health/ready` → checks that the CMS is reachable (readiness; used by the probes).

## Acceptance criteria
- **AC-S01-01** Given a clean clone, when `cp .env.example .env && docker compose up --build -d --wait` runs, then every service reports `healthy` (or `running` where there is no healthcheck) within 10 minutes.
- **AC-S01-02** `docker compose config` validates with no warnings.
- **AC-S01-03** Only ports 3000, 3001, 8080 and 9090 are published on the host.
- **AC-S01-04** `db` is reachable only on the internal network (no published port).
- **AC-S01-05** `git ls-files` contains no `.env`, no keys and no credentials other than `.env.example`.
- **AC-S01-06** Every image reference uses an exact version tag (no `latest`, no major-only tag). Checked by a script in `make lint`.
- **AC-S01-07** `cms` waits for `db` healthy, `frontend` waits for `cms` healthy, and `grafana` waits for `prometheus` healthy.
- **AC-S01-08** Data persists across `docker compose down && up`: content created before is still there afterwards.

## Tasks
- [x] `git init`, `.gitignore` (`.env`, `node_modules`, `vendor`, `web/core`, keys, test reports), `.editorconfig`.
- [x] `.env.example` exactly as above.
- [x] `docker-compose.yml` with all services. The `cms` and `frontend` build contexts can start as placeholders until S02 and S09 land.
- [x] `Makefile` with the targets from testing-strategy.md.
- [x] `scripts/check-pinned-images.sh` (AC-S01-06).
- [x] `docs/versions.md`: Docker, Compose, Node, PHP, Composer, Drupal and every image tag.
- [x] `docs/openapi.yaml` v1 draft from the S07 and S08 contracts.
- [x] Tests: `tests/integration/platform.test.ts` covering AC-S01-01..04 and 07. AC-S01-05 and 06 are checked in `make lint`.
- [x] AC-S01-08 (persistence across restart): `tests/integration/platform.slow.test.ts`, run by `make test-persistence` and in the CI stack job.
