# Running it for real

What the containers look like, what would change before production, how the platform grows
to more channels and sites, and what is deliberately left for later.

## Containers and images

Two custom images, `cms` and `frontend`. Everything else runs pinned upstream images.

| Brief §7.1 asks for | `cms` (Drupal) | `frontend` (Next.js) |
|---|---|---|
| Multi-stage build | `ext-build` compiles PHP extensions, `vendor` installs locked Composer packages, `runtime` gets neither compilers nor Composer | `deps` installs, `build` makes the standalone output, `runtime` is plain Alpine with only the Node.js binary |
| Size | about 1.2 GB (Debian PHP + Apache, Drupal core and contrib) | about 240 MB (AC-S09-10 sets a 250 MB limit) |
| Layer caching | lockfiles copied and installed before the source, so a code change doesn't reinstall dependencies; CI uses the GitHub Actions layer cache | same; npm cache mount |
| Pinned and reproducible | `php:8.3.36-apache-trixie`, `composer.lock` | `node:24.23.0-alpine3.23`, `alpine:3.23.8`, `package-lock.json` |
| Build vs runtime dependencies | dev packages and tools only in the separate `dev` stage used by CI | dev dependencies never reach `runtime` |
| Non-root | `www-data`; code owned by root and read-only to Apache | `node` (uid 1000) |
| Secure configuration | no secrets baked in; OAuth keys generated at first start into a volume; `apt-get upgrade` for OS fixes; Trivy gate | same, `apk upgrade`; Trivy gate |
| `.dockerignore` | [`cms/.dockerignore`](../../cms/.dockerignore) | [`frontend/.dockerignore`](../../frontend/.dockerignore) |
| Health check | `HEALTHCHECK` on `/health` (database reachable, Drupal bootstrapped) | `HEALTHCHECK` on `/api/health` |

Images are checked by hadolint, scanned by Trivy (fails on fixable CRITICAL or HIGH), and
published with an SBOM and provenance. Three Drupal core CVEs are ignored in
[`.trivyignore`](../../.trivyignore): they are fixed in 11.4, but Trivy's database lists fixes only
for older branches. Each entry has a reason and a review date.

**Compose** ([`docker-compose.yml`](../../docker-compose.yml)): one internal network, named volumes for
the database, public files, private files, OAuth keys, Prometheus and Grafana, and
`depends_on: condition: service_healthy` so the CMS waits for MariaDB and the frontend waits
for the CMS. Every service has a health check except `mysqld-exporter`, whose distroless
image has no shell to run one; Prometheus reports it as a target instead. cAdvisor runs
privileged because it reads the host's cgroups. That is acceptable locally and is replaced
by the host's own node and container metrics in production.

Published ports: 3000 (frontend), 8080 (CMS), 3001 (Grafana), 9090 (Prometheus). The CMS
port publishes all of Drupal, including JSON:API and the user routes: locally that lets the
access tests prove the rules hold without the BFF. In production only the admin UI and
`/oauth/token` would be reachable from outside, and JSON:API only from the BFF's network.

## The public demo

A live copy runs at [3-222-86-86.sslip.io](https://3-222-86-86.sslip.io), with the API
reference at [/api-docs](https://3-222-86-86.sslip.io/api-docs) and a read-only Grafana at
[grafana.3-222-86-86.sslip.io](https://grafana.3-222-86-86.sslip.io). Sign in as `reader` /
`reader-demo` or `editor` / `editor-demo`. It runs on one AWS Lightsail instance, deployed by
hand with [`deploy/demo.sh`](../../deploy/demo.sh) (`create`, `update [tag]`, `reset`, `status`, `destroy`).
It uses the published release images and the same Compose file, plus
[`deploy/docker-compose.demo.yml`](../../deploy/docker-compose.demo.yml): Caddy in front with HTTPS,
no other ports open, `/api/metrics` blocked, security headers on, only the CMS's public files
reachable, and Grafana read-only. Content resets to the seed every night at 03:00 UTC
([D32](../decisions.md#d32--optional-public-demo-on-one-lightsail-instance-behind-caddy-accepted)).

Checked from outside the server: the certificate is from Let's Encrypt; `/api/metrics`,
Drupal's admin login and `/jsonapi` all return 404; the CMS hostname serves only the public
images; the session cookie is `Secure`; and signed in as the editor, the drafts request
returns 200.

## From local to production

The images and Compose file are the unit of release: `IMAGE_TAG=v1.0.0 docker compose pull
&& docker compose up -d --wait`. To run it for real:

| Area | Local | Production |
|---|---|---|
| Hosting | Docker Compose on one machine | Kubernetes or a container platform. Each service is already a separate image with health checks and config from the environment |
| Database | MariaDB container with a named volume | Managed or replicated MariaDB, with backups and restore tests |
| Files | Named volumes | Shared storage (S3-compatible or NFS) so several CMS containers see the same files |
| Secrets | `.env` with local-only values | A secret store; `SESSION_SECRET`, OAuth keys and client secrets rotated |
| TLS and edge | Plain HTTP on localhost | A TLS-terminating proxy or CDN in front of the frontend; `Secure` cookie flag on |
| Caching | No server cache: every request reaches Drupal. Anonymous API answers carry `Cache-Control: public, max-age=60`; signed-in answers are `private, no-store` | A CDN honours those headers for anonymous traffic; purge on publish with Drupal cache tags |
| Scaling the frontend | One instance | Stateless except for the logout list (D27): add Redis for shared revocation, then scale horizontally |
| Scaling the CMS | One instance | Several Apache/PHP containers behind a load balancer; Redis or Memcache for Drupal's cache |
| Search | JSON:API filters | Search API with Solr or OpenSearch behind the same `/api/v1` contract (D7) |
| Monitoring | Prometheus and Grafana containers, no notifications | Alertmanager to the team's channel, Loki for logs, long-term metric storage |

## Adding a channel or a site

Content is managed once and delivered anywhere through `/api/v1`:

- **Another app or website** registers its own OAuth client in Drupal (the `other-channel`
  client is the working example) and calls `/api/v1` with a bearer token. Access rules
  follow the user, not the channel, because Drupal decides.
- **Another site with its own look** reuses the API, and can start from this frontend as a
  template.
- **Multi-site** (several sites sharing one content pool, with per-site selection): add a
  "site" taxonomy or entity reference on Knowledge Content, filter on it in `/api/v1`, and,
  where sites need private content, add a grant realm per site in `knowledge_access` (the same
  pattern as per-group access, D11).
- **Non-breaking growth:** new fields and filters are additive in v1. A breaking change ships as
  `/api/v2`, with `Deprecation` and `Sunset` headers on v1.

## Security gaps before production

Each is known and out of the brief's scope, but would be fixed before going live:

- **No rate limiting on sign-in.** `/api/v1/auth/login` and Drupal's `/oauth/token` accept
  unlimited attempts. Add a limit per IP and per user at the proxy, or with Drupal's flood
  control on the token endpoint.
- **No CSP violation reporting.** Pages carry a nonce-based Content-Security-Policy and the
  usual security headers
  ([D38](../decisions.md#d38--a-nonce-based-content-security-policy-and-security-headers-set-by-nextjs-accepted)),
  but violations are only visible in the browser. In production, add `report-to` with an
  endpoint that feeds the logs.
- **`/api/metrics` is public.** Locally Prometheus scrapes it over the internal network, but
  the port is published. In production the endpoint is reachable only from the monitoring
  network, or protected with a token.
- **Login accepts a request without an `Origin` header.** Browsers always send one on a
  cross-site POST, so CSRF protection holds, and non-browser clients can still sign in. Writes
  with a cookie require a matching `Origin`.
- **Password grant (D5, D24).** Deprecated in OAuth 2.1. The BFF is its only user, on the
  server. Authorization code with PKCE is the first follow-up; it changes the sign-in
  flow (a redirect to Drupal and a callback route), not the API or the access rules.
- **Featured images are public (D14).** A restricted item's image is reachable by anyone who
  knows its URL. PDFs are private.
- **Logout is tracked in memory (D27).** It holds for one frontend instance, because Simple
  OAuth 6 has no token revocation endpoint; the access token expires after 15 minutes anyway.

## Next steps

- **Sign-in:** authorization code with PKCE; shared session revocation (Redis).
- **Editorial workflow:** a third state or forward revisions, so a draft can sit behind a
  live version (D22). Scheduled publishing.
- **Access:** per-group restricted access through extra grant realms (D11).
- **Editing:** an accessible rich-text editor (the body is a plain HTML text area today).
- **Rendering edge case:** if the CMS fails between the frontend's health check and the page
  render, the page shows 500 instead of 503 (D20).

## Where AI fits next

The platform is built so AI features can be added behind the same API without touching
access control:

| Feature | How | Guard rails |
|---|---|---|
| Semantic search | Embed title, summary and body on publish; store vectors next to the Search API index; add `mode=semantic` to `GET /knowledge` | Results still come from Drupal with the caller's token, so restricted and draft items never leak through the index |
| Summaries | Draft a summary from the body in the editor form, for the editor to accept or change | A suggestion only: a person publishes |
| Auto-tagging | Suggest category and tags from the existing taxonomy when an item is saved | Suggestions limited to existing terms; editors confirm |
| Alt text | Suggest alt text for uploaded images | Editors review it; it stays a required, human-checked field |
| Ask the content | A question-answering endpoint grounded in the items the caller may read, with links to sources | Retrieval runs with the caller's permissions; answers cite items |

Each runs through a model the institution approves (hosted or local), records what was
suggested and what was accepted, and can be switched off per feature.
