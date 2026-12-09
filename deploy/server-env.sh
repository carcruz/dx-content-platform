#!/usr/bin/env bash
# Runs on the demo server (decision D32). Writes .env for the public demo from
# .env.example: random secrets the first time (kept on later runs, so sessions and the
# database keep working), and the host names and image tag on every run.
# Usage: deploy/server-env.sh <demo-host> <image-tag>
set -euo pipefail
cd "$(dirname "$0")/.."
host="$1" tag="$2"

set_var() { # set_var NAME VALUE: replace the line, or append it
  { grep -v "^$1=" .env || true; echo "$1=$2"; } > .env.tmp
  cat .env.tmp > .env && rm .env.tmp
}
random() { openssl rand -hex 24; }

if [[ ! -f .env ]]; then
  cp .env.example .env
  for name in MARIADB_PASSWORD MARIADB_ROOT_PASSWORD MYSQLD_EXPORTER_PASSWORD DRUPAL_HASH_SALT \
    DRUPAL_ADMIN_PASSWORD OAUTH_CLIENT_SECRET OAUTH_OTHER_CLIENT_SECRET SESSION_SECRET \
    GRAFANA_ADMIN_PASSWORD; do
    set_var "$name" "$(random)"
  done
  # The two demo logins are public on purpose (README, "Live demo"); content resets nightly.
  set_var DRUPAL_EDITOR_PASSWORD editor-demo
  set_var DRUPAL_READER_PASSWORD reader-demo
  chmod 600 .env
  echo "server-env: created .env with new secrets"
fi

# Shown on the sign-in page (D33); the same public logins as above.
set_var DEMO_ACCOUNTS "reader:$(grep '^DRUPAL_READER_PASSWORD=' .env | cut -d= -f2),editor:$(grep '^DRUPAL_EDITOR_PASSWORD=' .env | cut -d= -f2)"
set_var COMPOSE_FILE docker-compose.yml:deploy/docker-compose.demo.yml
set_var IMAGE_TAG "$tag"
set_var DEMO_HOST "$host"
set_var FRONTEND_PUBLIC_URL "https://$host"
set_var CMS_PUBLIC_URL "https://cms.$host"
echo "server-env: $host, images $tag"
