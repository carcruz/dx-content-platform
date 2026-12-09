# S11: Observability: Prometheus, Grafana, logs

**Lane:** Ops · **Wave:** 1 · **Depends on:** S01 · **Requirements:** R-OBS-01..06

## Goal
Grafana answers three questions at a glance: **Is it up? Is it working for users? If not, where is it broken?**
Tests stop regressions before a merge. Grafana catches the ones that only show up at runtime: a dead container, a broken upstream, a slow query, an error spike after a change.

## Owns
`monitoring/` (Prometheus config and rules, Grafana provisioning and dashboards, blackbox config), `frontend/lib/metrics.ts`, `frontend/app/api/metrics/`

## Metrics sources

| Source | How | What it gives |
|---|---|---|
| Frontend + BFF | `prom-client` at `/api/metrics` | RED metrics per API route, upstream calls to Drupal, auth events, Node process metrics |
| Blackbox exporter | HTTP probes every 15s | Synthetic user checks, independent of the app's own metrics (see below) |
| cAdvisor | container metrics | CPU, memory, restarts and network per container |
| mysqld-exporter | MariaDB metrics | connections, queries per second, slow queries |
| Prometheus | self | scrape health (`up`) |

Drupal exposes no native Prometheus metrics. It is observed through probes, cAdvisor, MariaDB and the BFF's upstream metrics, which is the trade-off recorded in decisions.md. A Drupal metrics module is a later improvement.

### Application metrics (frontend)
```
http_requests_total{route, method, status}                 counter
http_request_duration_seconds{route, method}               histogram
upstream_requests_total{target="drupal", operation, status} counter
upstream_request_duration_seconds{target, operation}       histogram
auth_events_total{event="login_success|login_failure|logout|refresh_failure"}
content_writes_total{operation="create|update", result="ok|validation|forbidden|error"}
```
`route` is the route template (`/api/v1/knowledge/[id]`), never the raw URL, to keep label cardinality low.

### Synthetic probes (blackbox)
| Probe | Target | Expects |
|---|---|---|
| `cms_health` | `http://cms:8080/health` | 200 |
| `frontend_ready` | `http://frontend:3000/api/health/ready` | 200 |
| `api_list` | `http://frontend:3000/api/v1/knowledge?pageSize=1` | 200, body contains `"data"` |
| `api_restricted_guard` | `/api/v1/knowledge/<seeded RP uuid>` as anonymous | **401** (an access-control regression trips this probe) |
| `home_page` | `http://frontend:3000/` | 200, body contains `Knowledge` |

The `api_restricted_guard` probe makes Grafana show live whether restricted content is leaking, not just whether services are up.

## Dashboards (provisioned as code, `monitoring/grafana/dashboards/*.json`)
1. **Platform overview** (home dashboard): one stat per service (`up`), one per probe (success, latency), active alerts, and API request rate and 5xx rate across the top.
2. **API (RED):** rate, errors and duration (p50/p95/p99) per route, status code breakdown, upstream Drupal latency and errors, auth events, content writes.
3. **Containers:** CPU, memory and restarts per container (cAdvisor), plus MariaDB connections and queries.
4. (C) **Logs:** Loki panel filtered by service and request ID.

## Alert rules (`monitoring/prometheus/rules/*.yml`)
| Alert | Expression (sketch) | For |
|---|---|---|
| `ServiceDown` | `up == 0` | 1m |
| `ProbeFailed` | `probe_success == 0` | 1m |
| `AccessGuardBroken` | `probe_success{probe="api_restricted_guard"} == 0` | 0m |
| `HighErrorRate` | 5xx share of `http_requests_total` over 5m > 5% | 5m |
| `SlowApi` | p95 `http_request_duration_seconds` > 1s | 10m |
| `ContainerRestarting` | increase of container restarts > 2 in 10m | 0m |

Alerts are visible in Prometheus and Grafana. No notification channel is set up (local only), and this is documented.

## Logging
- Every custom service logs JSON lines to stdout: `ts, level, service, requestId, msg, …`.
- The BFF passes `X-Request-Id` to Drupal. Apache's access log format includes it, so one request can be followed through both services.
- `docker compose logs -f frontend cms | grep <requestId>` is the documented troubleshooting path.
- (C) Loki and Grafana Alloy collect the container logs, so the same search works in Grafana.

## Acceptance criteria
- **AC-S11-01** After `make up`, every Prometheus target reports `up == 1` (`/api/v1/targets`).
- **AC-S11-02** Grafana at `:3001` loads with the provisioned Prometheus datasource and the dashboards above, found by UID through `/api/search`. Admin credentials come from `.env`.
- **AC-S11-03** Every probe reports `probe_success == 1` on a healthy stack.
- **AC-S11-04** Stopping `cms` makes `ServiceDown` / `ProbeFailed` fire within 2 minutes. Starting it again clears them.
- **AC-S11-05** Making a few API requests increases `http_requests_total` for the matching route template and status.
- **AC-S11-06** `promtool check config` and `promtool check rules` pass. The dashboard JSON passes a lint (valid JSON, unique UIDs, every panel has a datasource).
- **AC-S11-07** One request's `X-Request-Id` appears in both the frontend and the cms logs.
- **AC-S11-08** Prometheus and Grafana data survive `docker compose down && up` (named volumes).
- **AC-S11-09** Changing the anonymous restricted-detail response to 200 (a simulated regression) makes `AccessGuardBroken` fire. Proven once in a test with a stubbed probe target, and documented.

## Tasks
- [x] `prometheus.yml`: scrape jobs, blackbox relabelling, rule files.
- [x] Blackbox modules (`http_2xx`, `http_401`, `http_body_match`).
- [x] `prom-client` setup and route instrumentation helper in the BFF.
- [x] Grafana provisioning: datasource, dashboard provider, three dashboards, home dashboard setting.
- [x] mysqld-exporter user (created by a DB init script with a local-only password from `.env`).
- [x] Smoke checks in `scripts/smoke.sh`: targets up, probes green, dashboards present.
- [x] Tests: AC-S11-01..03 and 05 in `tests/integration/observability.test.ts`. 04 and 09 as a slower tagged suite (`@slow`). 06 in lint. 07 as an integration test that reads `docker compose logs`.
  - Done as: 04 live in `observability.slow.test.ts` (`SLOW=1`) plus promtool unit tests; 09 as a promtool unit test with a stubbed probe series (`monitoring/prometheus/tests/platform.test.yml`); 08 live in the slow suite. 07 frontend half passes; the cms half is `it.fails` until the Drupal image (S02) logs `%{X-Request-Id}i`.
- [ ] `/api/v1` handlers call `recordHttpRequest` and `trackUpstream` (API lane, one line each in `frontend/lib/api/http.ts` and the Drupal client).
- [ ] Flip `SMOKE_USER_PATHS=1` in `.env.example` once CMS seed data and the API are on main (integrator).
