# Pinned versions

Every version the platform depends on. Image tags are exact (enforced by
`scripts/check-pinned-images.sh`); npm and Composer versions are locked by the
committed lockfiles. Update this file whenever a pin changes.

## Container images

| Service | Image | Notes |
|---|---|---|
| db | `mariadb:11.4.13` | MariaDB 11.4 LTS |
| cms | `php:8.3.36-apache-trixie` (runtime), `composer:2.9.8` (build) | S02 multi-stage build. Trixie rather than bookworm: newer Debian base, fewer known CVEs |
| frontend | `node:24.23.0-alpine3.23` | Node 24 LTS |
| prometheus | `prom/prometheus:v3.16.0` | also used for `promtool` in `make lint` |
| grafana | `grafana/grafana:13.0.14` | |
| cadvisor | `gcr.io/cadvisor/cadvisor:v0.55.1` | |
| blackbox | `prom/blackbox-exporter:v0.29.1` | |
| caddy (public demo only) | `caddy:2.11.9-alpine` | `deploy/docker-compose.demo.yml`, D32 |
| mysqld-exporter | `prom/mysqld-exporter:v0.21.0` | |
| E2E runner | `mcr.microsoft.com/playwright:v1.59.1-noble` | must match `@playwright/test` in `tests/package.json` |
| CI lint | `rhysd/actionlint:1.7.7` | |
| CI Dockerfile lint | `hadolint/hadolint:v2.15.1` | config in `.hadolint.yaml` |
| CI image and filesystem scan | `aquasec/trivy:0.76.2` | fails on fixable CRITICAL/HIGH |

## Application dependencies

| Component | Version | Locked by |
|---|---|---|
| Drupal core | 11.4.14 | `cms/composer.lock` (S02) |
| Drush | 13.8.1 | `cms/composer.lock` |
| Simple OAuth | 6.1.5 | `cms/composer.lock` |
| Simple OAuth password grant | 2.1.0 | `cms/composer.lock` (D24) |
| Frontend metrics | prom-client 15.1.3 | `frontend/package-lock.json` |
| Test tooling | Vitest 5.1.1, Playwright 1.59.1, axe-core/playwright 4.14.1, TypeScript 6.0.3 | `tests/package-lock.json` |
| Documentation site | VitePress 1.6.4, mermaid 11.17.2 | `docs/package-lock.json` (D30) |

npm installs for this repo used `--before=<date two weeks earlier>` so that
fresh releases are not picked up before they have had time to settle.

## Local toolchain (verified on)

| Tool | Version |
|---|---|
| Docker Engine | 29.5.3 (Colima, 6 CPU / 12 GB) |
| Docker Compose | 5.1.4 |
| Node.js (host, for tests) | 24.15.0 |
| GNU Make | 3.81 |

Recommended minimum for reviewers: Docker with 4 CPUs and 8 GB RAM available to containers.

## GitHub Actions (pinned by commit SHA)

| Action | Tag |
|---|---|
| `actions/checkout` | v7.0.1 |
| `actions/setup-node` | v7.2.0 |
| `actions/upload-artifact` | v7.0.2 |
| `dorny/paths-filter` | v4.0.3 |
| `actions/download-artifact` | v8.0.2 |
| `actions/attest-build-provenance` | v4.2.2 |
| `docker/setup-buildx-action` | v4.4.1 |
| `docker/build-push-action` | v7.4.0 |
| `docker/login-action` | v4.8.0 |
| `docker/metadata-action` | v6.2.0 |
| `actions/configure-pages` | v6.0.0 |
| `actions/upload-pages-artifact` | v5.0.0 |
| `actions/deploy-pages` | v5.0.1 |
