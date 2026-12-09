#!/usr/bin/env bash
# Quick end-to-end health check of a running stack (testing-strategy.md, layer 8).
# Exits non-zero on the first failure, with a readable message.
# Extended by later specs: per-role API calls (S07).
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] && set -a && source .env && set +a

FRONTEND="${FRONTEND_PUBLIC_URL:-http://localhost:3000}"
CMS="${CMS_PUBLIC_URL:-http://localhost:8080}"
# Host where Prometheus and Grafana ports are published (e.g. `docker` when the stack runs in a docker-in-docker CI job).
HOST="${SMOKE_HOST:-localhost}"
PROM="http://${HOST}:${PROMETHEUS_PORT:-9090}"
GRAFANA="http://${HOST}:${GRAFANA_PORT:-3001}"
WAIT_SECONDS="${SMOKE_WAIT_SECONDS:-90}"

pass() { printf '  \033[32mok\033[0m   %s\n' "$1"; }
fail() { printf '  \033[31mFAIL\033[0m %s\n' "$1"; exit 1; }

expect_status() { # url expected-status label
  local code; code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$1" || true)"
  [[ "$code" == "$2" ]] && pass "$3 ($code)" || fail "$3: expected $2, got ${code:-no response} from $1"
}

echo "Containers"
unhealthy="$(docker compose ps --format '{{.Service}} {{.State}} {{.Health}}' | awk '$2!="running" || ($3!="" && $3!="healthy")')"
[[ -z "$unhealthy" ]] && pass "all services running and healthy" || fail "not healthy: $unhealthy"

echo "Health endpoints"
expect_status "$CMS/health" 200 "cms /health"
expect_status "$FRONTEND/api/health" 200 "frontend /api/health"
expect_status "$FRONTEND/api/health/ready" 200 "frontend /api/health/ready"

echo "Monitoring"
expect_status "$PROM/-/ready" 200 "prometheus ready"
deadline=$((SECONDS + WAIT_SECONDS))
while :; do
  down="$(curl -s "$PROM/api/v1/targets?state=active" | jq -r '.data.activeTargets[] | select(.health != "up") | "\(.labels.job) \(.labels.instance) \(.health)"')"
  [[ -z "$down" ]] && break
  (( SECONDS > deadline )) && fail "prometheus targets not up after ${WAIT_SECONDS}s: $down"
  sleep 3
done
pass "all prometheus targets up"
# Synthetic probes (S11). probe_platform must always pass. probe_user_paths covers
# /api/v1 against real Drupal content, so it only works once the API (S07) and the CMS
# with seed data (S02-S05) are both on main. SMOKE_USER_PATHS (from .env) decides:
#   0 (default)  skip api_list and api_restricted_guard
#   1            enforce them. The integrator flips .env.example to 1 when CMS and API
#                have landed; tests/integration/observability.test.ts reads the same flag
#                and turns red (it.fails starts passing) as soon as the probes work while
#                the flag is still 0, so the flip cannot be forgotten.
required_probes="cms_health frontend_ready home_page"
if [[ "${SMOKE_USER_PATHS:-0}" == "1" ]]; then
  required_probes+=" api_list api_restricted_guard"
else
  echo "  skip api_list, api_restricted_guard (SMOKE_USER_PATHS=${SMOKE_USER_PATHS:-0})"
fi
probe_regex="$(tr ' ' '|' <<<"$required_probes")"
deadline=$((SECONDS + WAIT_SECONDS))
while :; do
  # Every required probe must have reported, and succeeded, at least once.
  bad="$(curl -s "$PROM/api/v1/query" --data-urlencode "query=probe_success{probe=~\"$probe_regex\"}" \
    | jq -r --arg want "$required_probes" '
        ($want | split(" ")) as $w
        | [.data.result[] | select(.value[1] == "1") | .metric.probe] as $ok
        | $w - $ok | join(" ")')"
  [[ -z "$bad" ]] && break
  (( SECONDS > deadline )) && fail "probes not succeeding after ${WAIT_SECONDS}s: $bad"
  sleep 3
done
pass "blackbox probes succeeding: $required_probes"

expect_status "$GRAFANA/api/health" 200 "grafana health"
grafana_get() { curl -s -u "${GRAFANA_ADMIN_USER}:${GRAFANA_ADMIN_PASSWORD}" "$GRAFANA$1"; }
ds="$(grafana_get /api/datasources/uid/prometheus | jq -r '.uid // empty')"
[[ "$ds" == "prometheus" ]] && pass "grafana prometheus datasource provisioned" || fail "grafana datasource 'prometheus' missing"
for uid in platform-overview api-red containers; do
  title="$(grafana_get "/api/dashboards/uid/$uid" | jq -r '.dashboard.title // empty')"
  [[ -n "$title" ]] && pass "grafana dashboard $uid ($title)" || fail "grafana dashboard $uid missing"
done
home="$(grafana_get /api/dashboards/home | jq -r '.dashboard.uid // empty')"
[[ "$home" == "platform-overview" ]] && pass "grafana home dashboard is platform-overview" \
  || fail "grafana home dashboard is '${home}', expected platform-overview"

echo "Smoke test passed"
