# Observability

Prometheus and Grafana, provisioned from files in `monitoring/`, running locally with no paid
tooling ([D8](../decisions.md#d8)). The aim is to
answer "does the platform work **for users**?", not just "are the containers up?"

## What is collected

```mermaid
flowchart LR
  prom[Prometheus] -->|/api/metrics| fe[frontend: RED, upstream, auth, writes, Node.js runtime]
  prom --> bb[blackbox-exporter]
  bb -->|probes| fe
  bb -->|/health| cms
  prom --> cad[cAdvisor: CPU, memory, restarts]
  prom --> mx[mysqld-exporter] --> db[(MariaDB)]
  graf[Grafana] --> prom
```

| Source | Gives |
|---|---|
| Frontend `/api/metrics` (`prom-client`) | Requests, errors and latency per **route template** (bounded label values), every call to Drupal by operation, sign-in events, content writes, Node.js runtime |
| Blackbox probes | `cms_health`, `frontend_ready`, `home_page`, `api_list`, **`api_restricted_guard`** |
| cAdvisor | Per-container CPU, memory, network, restarts |
| mysqld-exporter | Connections, queries, slow queries, buffer pool |

Drupal has no native Prometheus metrics. It is observed through probes, cAdvisor, MariaDB
metrics and the BFF's upstream metrics
([D17](../decisions.md#d17)).

## The access guard probe

Every 15 seconds, blackbox requests a known restricted item **anonymously** and expects
**401**. If it gets a 200, restricted content is leaking. If it gets anything else, the guard
contract changed. Either way `AccessGuardBroken` fires. This is the runtime counterpart of the
access-matrix tests.

## Dashboards

| Dashboard | Shows |
|---|---|
| **Platform overview** (home) | Service up/down, every probe, the access guard, active alerts, API rate and errors |
| **API (RED)** | Rate, errors and p50/p95/p99 per route; Drupal upstream latency and failures; auth events; content writes |
| **Containers + MariaDB** | CPU, memory, network and restarts per service; MariaDB health; Node.js event loop and heap |

These screenshots come from the public demo, which you can open read-only at
[grafana.3-222-86-86.sslip.io](https://grafana.3-222-86-86.sslip.io). The dip in the probe charts near 10:00 is a
deploy restarting the CMS and frontend.

![Platform overview: every service up, no firing alerts or restarts, all five user-path probes passing, the access guard answering 401, and probe latency over six hours](../screenshots/grafana-overview.png)

![API (RED): requests per second, 5xx ratio and p50/p95/p99 latency per route, with rate by route and responses by status code over six hours](../screenshots/grafana-api.png)

![Containers + MariaDB: uptime, restarts, CPU and memory per service, with CPU, memory and network over six hours](../screenshots/grafana-containers.png)

## Alerts

[`monitoring/prometheus/rules/platform.yml`](../../monitoring/prometheus/rules/platform.yml),
unit-tested with `promtool test rules`:

| Alert | Fires when |
|---|---|
| `ServiceDown` | a scrape target is down |
| `ProbeFailed` | any synthetic probe fails |
| `AccessGuardBroken` | the restricted-item probe gets anything but 401 |
| `HighErrorRate` | more than 5% of a route's responses are 5xx for 5 minutes (health routes excluded) |
| `SlowApi` | a route's p95 latency stays above 1 second for 10 minutes |
| `ContainerRestarting` | a container restarted more than twice in 10 minutes |

No notification channel is set up locally. Alertmanager is the next step.

## Logs and following a request

Every service logs to stdout (`docker compose logs`). The frontend writes **one JSON line per
request**. Every API response carries `X-Request-Id` (the caller's id if it is a safe value,
otherwise a new UUID). The BFF forwards it to Drupal, and Apache writes it into the CMS access
log, so one id follows a request across both services:

```bash
curl -si http://localhost:3000/api/v1/knowledge | grep -i x-request-id
docker compose logs frontend cms | grep <request-id>
```

## Troubleshooting

| Symptom | Look at |
|---|---|
| A service is unhealthy | `docker compose ps`, then `docker compose logs <service>`. The CMS logs each init step as JSON |
| Pages show "temporarily unavailable" | The CMS is down or still installing: `docker compose ps cms` |
| `AccessGuardBroken` | Check `knowledge_access` is enabled and grants are built (`drush php:eval "var_dump(node_access_needs_rebuild());"`) |
| Slow API | API (RED) dashboard: is the time in the BFF or in upstream Drupal? |
| Content looks wrong after experiments | `make reset` reinstalls Drupal and the seed content |

More symptoms (ports, Docker resources): [README → Monitoring, security and limitations](../../README.md#monitoring-security-and-limitations).
Spec: [S11](../specs/S11-observability.md).
