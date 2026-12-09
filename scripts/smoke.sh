#!/usr/bin/env bash
# Quick end-to-end health check of a running stack (testing-strategy.md, layer 8).
# Exits non-zero on the first failure, with a readable message.
# Extended by later specs: per-role API calls (S07), dashboards by UID (S11).
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] && set -a && source .env && set +a

FRONTEND="${FRONTEND_PUBLIC_URL:-http://localhost:3000}"
CMS="${CMS_PUBLIC_URL:-http://localhost:8080}"
PROM="http://localhost:${PROMETHEUS_PORT:-9090}"
GRAFANA="http://localhost:${GRAFANA_PORT:-3001}"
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
probes="$(curl -s "$PROM/api/v1/query" --data-urlencode 'query=probe_success == 0' | jq -r '.data.result[].metric.instance')"
[[ -z "$probes" ]] && pass "all blackbox probes succeeding" || fail "failing probes: $probes"
expect_status "$GRAFANA/api/health" 200 "grafana health"
ds="$(curl -s -u "${GRAFANA_ADMIN_USER}:${GRAFANA_ADMIN_PASSWORD}" "$GRAFANA/api/datasources/uid/prometheus" | jq -r '.uid // empty')"
[[ "$ds" == "prometheus" ]] && pass "grafana prometheus datasource provisioned" || fail "grafana datasource 'prometheus' missing"

echo "Smoke test passed"
