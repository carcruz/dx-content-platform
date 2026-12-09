#!/usr/bin/env bash
# CMS entrypoint (spec S02). Idempotent: safe on every container start.
#   1. Wait for the database.
#   2. Empty database (or an install that never finished): install Drupal from
#      config/sync, generate OAuth keys, create users and consumers, seed content.
#   3. Already installed: `drush deploy` (updb, config:import, cache rebuild),
#      then re-apply users and OAuth consumers from the environment.
#   4. Rebuild node access grants if Drupal flagged them as stale.
#   5. Hand over to the CMD (Apache).
set -euo pipefail

APP=/var/www/html
cd "$APP"

log() { printf '{"service":"cms","component":"init","step":"%s","msg":"%s"}\n' "$1" "$2"; }
fail() { log "$1" "FAILED: $2"; exit 1; }

# The marker written as the very last step of a first install. Its absence on a
# non-empty database means a previous install was interrupted: start again.
INSTALL_MARKER=platform.install_complete

db_query() { # php snippet using $pdo; prints the result
  php -r '
    $dsn = sprintf("mysql:host=%s;port=%s;dbname=%s", getenv("MARIADB_HOST") ?: "db", getenv("MARIADB_PORT") ?: "3306", getenv("MARIADB_DATABASE"));
    try { $pdo = new PDO($dsn, getenv("MARIADB_USER"), getenv("MARIADB_PASSWORD"), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 3]); }
    catch (Throwable $e) { exit(2); }
    '"$1"
}

wait_for_db() {
  local tries=60
  until db_query 'exit(0);'; do
    tries=$((tries - 1))
    [[ $tries -gt 0 ]] || fail db "database not reachable after 120s"
    sleep 2
  done
  log db "database reachable"
}

is_installed() {
  db_query '
    try { $v = $pdo->query("SELECT value FROM key_value WHERE collection = \"state\" AND name = \"'"$INSTALL_MARKER"'\"")->fetchColumn(); }
    catch (Throwable $e) { exit(1); }
    exit($v ? 0 : 1);'
}

post_install_steps() {
  # Users, OAuth keys and consumers are derived from the environment, so they
  # are re-applied on every start: changing a password in .env takes effect on restart.
  if [[ -f scripts/users.php ]]; then
    drush php:script scripts/users.php || fail users "could not apply users"
    log users "admin, editor and reader in place"
  fi
  if [[ -f scripts/oauth.php ]]; then
    drush php:script scripts/oauth.php || fail oauth "could not apply OAuth keys and consumers"
    log oauth "keys and consumers in place"
  fi
}

[[ -f config/sync/core.extension.yml ]] || fail config "config/sync is empty: nothing to install from"
wait_for_db

if is_installed; then
  log deploy "existing site: running drush deploy"
  drush deploy -y || fail deploy "drush deploy failed"
  post_install_steps
else
  log install "no completed install found: installing from config/sync"
  drush site:install --existing-config -y \
    --account-name=admin \
    --account-mail=admin@example.com \
    --account-pass="${DRUPAL_ADMIN_PASSWORD:?DRUPAL_ADMIN_PASSWORD is required}" \
    || fail install "drush site:install failed"
  log install "Drupal installed from config/sync"
  post_install_steps
  if [[ -f scripts/seed/seed.php ]]; then
    drush php:script scripts/seed/seed.php || fail seed "seeding failed"
    log seed "sample content in place"
  fi
  drush state:set "$INSTALL_MARKER" 1 --input-format=integer
  log install "first install complete"
fi

grants="$(drush php:eval 'if (node_access_needs_rebuild()) { node_access_rebuild(); echo "rebuilt"; } else { echo "up to date"; }' 2>/dev/null | tail -n 1)" \
  || fail node-access "could not check node access grants"
log node-access "grants ${grants:-checked}"

log ready "starting $*"
exec "$@"
