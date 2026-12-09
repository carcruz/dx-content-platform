#!/usr/bin/env bash
# Runs on the demo server, nightly from cron (decision D32). Puts the content back to the
# seed: drops the database and the CMS file volumes, then starts again so init.sh
# reinstalls Drupal from config. Monitoring data and certificates are kept.
set -euo pipefail
cd "$(dirname "$0")/.."
project="$(grep '^COMPOSE_PROJECT_NAME=' .env | cut -d= -f2)"

docker compose stop caddy frontend cms mysqld-exporter db
docker compose rm -f cms db
docker volume rm "${project}_db-data" "${project}_cms-files-public" "${project}_cms-files-private"
docker compose up -d --wait
echo "reset-content: done at $(date -u +%FT%TZ)"
