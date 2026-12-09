# S02: Drupal image and automated install

**Lane:** CMS · **Wave:** 1 · **Depends on:** S01 · **Requirements:** R-DOC-01..09, R-CMP-03, R-CMP-04

## Goal
A custom, reproducible Drupal 11 image that installs itself from exported config on first start and updates itself on later starts, with no manual steps.

## Current state
Wave 0 left a **placeholder** `cms/Dockerfile` (plain Apache on 8080 as `www-data`, with a static `/health`). Replace it completely. Keep the contract: port 8080, `/health`, the OCI `image.source` label, and the volume paths in `docker-compose.yml` (`/var/www/html/web/sites/default/files`, `/var/www/private`, `/var/www/keys`).

## Owns
`cms/Dockerfile`, `cms/.dockerignore`, `cms/composer.json`, `cms/composer.lock`, `cms/docker/` (Apache and PHP config, entrypoint), `cms/scripts/init.sh`, `cms/web/sites/default/settings.php`, `cms/web/modules/custom/platform_health/`

## Design
- **Build stage** `composer:2.9.8`: `composer install --no-dev --prefer-dist --optimize-autoloader` with only `composer.json` and `composer.lock` copied first, for cache hits.
- **Runtime stage** `php:8.3.36-apache-trixie` (see `docs/versions.md`): only the PHP extensions Drupal needs (gd, pdo_mysql, opcache, zip, intl), Apache listening on 8080, running as `www-data`, `HEALTHCHECK` with curl on `/health`. Production opcache settings.
- `settings.php` reads everything from env vars: DB credentials, hash salt, `config_sync_directory = ../config/sync`, `file_private_path = /var/www/private`, and trusted host patterns for `localhost` and `cms`.
- **`init.sh`** (entrypoint, idempotent):
  1. Wait for the DB.
  2. If Drupal is not installed: `drush site:install --existing-config -y`, generate OAuth keys into the `cms-keys` volume, run the seed (S04).
  3. Otherwise: `drush deploy` (updb, config:import, cache rebuild).
  4. `drush node-access-rebuild` when needed.
  5. Hand over to Apache (`exec apache2-foreground`).
- `platform_health` module: route `/health` that pings the database and returns JSON. It is open to anonymous users and never cached.

## Acceptance criteria
- **AC-S02-01** On empty volumes, `cms` becomes healthy with Drupal installed from `config/sync` and no prompts.
- **AC-S02-02** A restart (`docker compose restart cms`) runs `drush deploy`, not a reinstall. Content is kept.
- **AC-S02-03** `drush config:status` reports no differences after install (active config equals sync).
- **AC-S02-04** The Apache process in the container runs as a non-root user (`docker compose exec cms id -u` is not 0, and the process list shows no root worker).
- **AC-S02-05** The final image contains no Composer binary, no dev dependencies and no build tools (checked by a shell assertion in CI).
- **AC-S02-06** `GET /health` returns 200 with `checks.database = "ok"`. With the DB stopped it returns 503.
- **AC-S02-07** Rebuilding after changing only a custom-module PHP file reuses the cached vendor layer (documented by build output in CI).
- **AC-S02-08** hadolint passes on `cms/Dockerfile`.
- **AC-S02-09** `GET /user/login` on the CMS works for `admin` (the admin path is managed separately from the frontend).

## Tasks
- [x] `composer.json`: `drupal/core-recommended`, `drupal/core-composer-scaffold`, `drush/drush`, `drupal/simple_oauth`, all pinned through the lockfile.
- [x] Multi-stage Dockerfile and `.dockerignore` (exclude `vendor`, `web/core`, `web/modules/contrib`, files, `.git`).
- [x] `settings.php` driven by env vars. No secrets in the file.
- [x] `init.sh` with clear log lines at each step, as JSON or prefixed text on stdout.
- [x] `platform_health` module.
- [x] Tests: integration tests for AC-S02-01, 02, 06 and 09. CI shell checks for 04, 05 and 08.
