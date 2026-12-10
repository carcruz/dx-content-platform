---
outline: 2
---

<!-- A new decision takes the next number and goes under its area, with <a id="dN"></a> before its ### heading. -->

# Architecture decisions

The choices that shaped the platform, grouped by area. Numbers follow the order the decisions were made; code and other pages cite them, so they don't change.

## Key decisions

| Decision | Trade-off accepted |
|---|---|
| BFF in front of Drupal, JSON:API kept internal ([D2](#d2)) | An extra layer to maintain, in exchange for one stable, documented contract and server-side tokens |
| Access enforced by node grants in Drupal ([D3](#d3)) | Grants need a permissions rebuild on install (automated) |
| Restricted is 401, draft is 404 ([D15](#d15)) | The *existence* of restricted items is not secret; drafts stay invisible |
| Password grant, used only by the BFF ([D5](#d5), [D24](#d24)) | Deprecated in OAuth 2.1. Authorization code + PKCE is the first follow-up; it changes the sign-in flow, not the API or the access rules |
| Session revocation in memory ([D27](#d27)) | Holds for one frontend instance. Redis is the step for several |
| Search via JSON:API filters ([D7](#d7)) | No relevance ranking or body search. Search API + Solr/OpenSearch fits behind the same contract |
| Two-state workflow, Draft and Published ([D22](#d22)) | Unpublishing is immediate, but a draft can't be staged behind a live version |
| Private PDFs, public images ([D14](#d14)) | A restricted item's image is reachable if someone knows its URL |
| Pages rendered per request, no Cache Components ([D20](#d20)) | Real 404/503 status codes instead of a prerendered 200 shell |
| Nonce-based Content-Security-Policy ([D38](#d38)) | Styles still allow inline values, which the home page overview needs |
| One repo, per-component pipelines and images ([D18](#d18)) | Reviewers clone one thing. Splitting later is cheap |
| GitHub Actions only ([D9](#d9)) | No second pipeline that could never run here |

## Platform

<a id="d1"></a>

### D1: Drupal 11 as the headless CMS

Drupal 11 rather than WordPress (the brief allows either). JSON:API, Content Moderation, taxonomy, fine-grained permissions and config management are all in core, so the content model and roles live as exported config and the install is reproducible. Drupal is also the standard CMS at EMBL-EBI. The cost is a heavier image and a steeper learning curve than WordPress.

<a id="d2"></a>

### D2: Next.js as frontend and backend-for-frontend

**Context:** Multiple websites and apps will consume the content. The brief asks for versioning, consistent errors, API docs and secure authentication.

**Decision:** Next.js (React). Its server-side route handlers expose a versioned public API at `/api/v1`, and Drupal JSON:API stays internal.

**Consequences:** One stable, documented contract (OpenAPI) for every consumer, independent of Drupal's internals. OAuth tokens stay on the server (httpOnly cookies), never in browser JavaScript. Search and pagination run on the server. The cost is an extra layer to maintain. Other channels can call `/api/v1` directly, or Drupal JSON:API with their own OAuth client.

<a id="d6"></a>

### D6: MariaDB

MariaDB, the most common database pairing for Drupal: well-supported official images and straightforward healthchecks.

<a id="d10"></a>

### D10: Drupal served by a single php:apache image

One `php:8.3-apache` image rather than nginx and php-fpm in two containers: one custom image, a simpler healthcheck and Compose graph. Apache listens on 8080 as `www-data`. The nginx + php-fpm split is the production-grade next step.

<a id="d18"></a>

### D18: Monorepo with per-component pipelines and images

**Context:** The CMS and frontend each need their own CI pipeline and registry image. The options were one repository or several (cms, frontend, platform/compose).

**Decision:** One repository. Each component has its own path-filtered pipeline (a reusable GitHub workflow called by an orchestrator) and its own image: `ghcr.io/<owner>/dx-content-platform/{cms,frontend}`. Images are linked to the repo through the `org.opencontainers.image.source` label, and carry build provenance attestations. Releases are lockstep (`vX.Y.Z` tags both images). The only required status check is an aggregator job, `ci-ok`, because path-filtered jobs that are skipped would otherwise block merges.

**Why not several repositories:** reviewers clone one repo and run one command. A contract change (`openapi.yaml`, seed data, env vars) lands atomically with the code on both sides of it. The full-stack test suite needs every component at a known version. Splitting would add a compose repo, cross-repo version pinning and multi-PR changes, with no benefit at this team size.

**Consequences:** A split stays cheap later: each component already has its own Dockerfile, pipeline, image, CODEOWNERS entry and contract (`/api/v1` + OpenAPI). The trigger for splitting is separate teams with different release cadences; the first step would be per-component version tags.

<a id="d26"></a>

### D26: Health check that answers before Drupal boots

a file included from `settings.php` answers `/health` with 503 JSON when the database is unreachable (Drupal cannot boot without it); otherwise the `platform_health` module serves the full check. Composer runs in a build stage based on the production PHP image (binary copied from `composer:2.9.8`) so extension checks match the runtime; the runtime stage removes compilers, and a separate `dev` target carries phpcs and PHPUnit.

## Content and workflow

<a id="d4"></a>

### D4: Publication workflow with core Content Moderation

Core Content Moderation, with Draft and Published states. It matches the required publication status and leaves room for review states later. The workflow is `editorial_knowledge`; editors get its `create_new_draft`, `publish` and `unpublish` transitions.

<a id="d22"></a>

### D22: Two-state workflow: Draft is a default-revision state

**Context:** AC-S03-04, AC-S05-06 and E2E-05 require that moving a published item to Draft hides it immediately. AC-S03-07 requires a pending draft to sit behind a live published revision. Content Moderation decides "default revision" per state, so both cannot hold with only Draft and Published.

**Decision:** Draft is a default-revision state; unpublishing takes effect at once. AC-S03-07 is superseded.

**Consequences:** Editors cannot stage changes to a live item as a draft. A third "Unpublished" state (or forward revisions) restores it later without API changes.

<a id="d12"></a>

### D12: Editors can edit all Knowledge Content

`edit any knowledge_content content`. Switching to "own content only" is a one-permission change.

<a id="d13"></a>

### D13: Content owner as a text field

The brief allows "text or user reference" for author/content owner.
A mandatory text field `field_content_owner` (a team or person, as organisations usually publish by team). The node author (uid) is still recorded for audit.

<a id="d14"></a>

### D14: Private supporting documents, public images

Files in `public://` are reachable by URL by anyone, which would leak restricted PDFs.
Supporting PDFs on `private://`, served through Drupal's access-checked file route and proxied by `/api/v1/files/{id}`. Featured images stay on `public://` for simplicity and caching; the trade-off (a restricted item's image is reachable if its URL is known) is documented.

<a id="d25"></a>

### D25: Writable but trimmed JSON:API

JSON:API is writable (S08 writes go through it with the user's token; entity and field access still apply). An event subscriber in `knowledge_hub` disables every resource type except `node--knowledge_content`, `taxonomy_term--category`, `taxonomy_term--tags`, `file--file` and `user--user`.

<a id="d39"></a>

### D39: A larger sample set with recent dates

The original 24 items proved the access rules but left the site looking empty: a visitor saw 12 items, two per category, and the home page overview stopped in July 2026. 48 more items (8 per category) bring the seed to 72, dated up to December 2026, so the listing, pagination and overview behave like a working site. They keep the same mix of access levels and states, avoid the search fixture words, and the tests that count items now expect 36, 54 and 72. The demo picks them up on its next content reset.

## Access and sign-in

<a id="d3"></a>

### D3: Restricted content enforced with Drupal node access grants

**Context:** Restricted and unpublished content must be protected on the server, across every endpoint.

**Decision:** A small custom module, `knowledge_access`, that implements node grants keyed on the Access level field.

**Consequences:** The rules apply everywhere Drupal checks access (JSON:API, views, entity queries), not only in our API layer. Grants require a permissions rebuild on install, which the init script handles.

<a id="d11"></a>

### D11: One restricted access level

The brief says readers see "authorised restricted content".
A single `restricted` level visible to every authenticated reader, via the `view restricted knowledge content` permission. Per-group restriction (e.g. the Group module or extra grant realms) is a documented extension; the node-grants design supports it without API changes.

<a id="d15"></a>

### D15: Status codes for hidden content

In `/api/v1`, a restricted item requested anonymously returns 401 (the item's existence is not secret; signing in may grant access). Drafts requested by non-editors return 404 (their existence is hidden). Drupal JSON:API keeps its native 403.

<a id="d23"></a>

### D23: Editors see drafts through a third grant realm

`knowledge_access` adds the realm `knowledge_unpublished` for users with `view any unpublished content`, and implements `hook_jsonapi_node_filter_access`, so editors get drafts in JSON:API collections. Published restricted items denied to a user are forbidden with a reason containing "restricted", which the BFF maps to 401 (drafts map to 404).

<a id="d5"></a>

### D5: Authentication flow

**Context:** The frontend must log users in and call protected operations securely.

**Options:**
- (a) OAuth2 authorization code + PKCE with Drupal as the authorization server and the Next.js server as a confidential client. This is current best practice.
- (b) Resource owner password grant: simpler, but deprecated in OAuth 2.1.

**Decision:** (b), the password grant, called only by the Next.js server (a confidential client). The browser never sees a token; it holds an encrypted httpOnly session cookie.

**Consequences:** Delivered within the deadline with the token kept server-side. The password grant is deprecated in OAuth 2.1 because the client handles the user's password; here that client is our own BFF, which limits the risk. Moving to (a) authorization code + PKCE is the first follow-up and changes only the login routes, not the API contract.

<a id="d24"></a>

### D24: Password grant via simple_oauth_password_grant, with consumer default scopes

simple_oauth 6 removed the password grant (D5), and tokens get roles only from scopes.
`drupal/simple_oauth_password_grant` 2.1.0 adds the grant. A decorator in `knowledge_hub` applies the consumer's scopes (`knowledge:reader`, `knowledge:editor`) when a token request names none; simple_oauth still limits a token to roles the user holds. Only the `frontend-bff` consumer can carry the administrator role, so the BFF can refuse admins (`admin_use_cms`). Reader and editor hold `debug simple_oauth tokens` so the BFF can read a bearer caller's roles from `/oauth/debug`. Access tokens last 15 minutes, refresh tokens 14 days.

<a id="d27"></a>

### D27: BFF session: AES-256-GCM cookie with Node crypto, revocation in memory

**Context:** S06 needs an encrypted, signed `kh_session` cookie holding the Drupal tokens, refreshed once when the access token expires, and a logout after which the same cookie stops working (AC-S06-04). Simple OAuth 6 has no token revocation endpoint.

**Options:** (a) `iron-session` (small, audited, but one more dependency and its own cookie API), (b) Node's built-in `crypto` with AES-256-GCM, (c) a server-side session store (Redis) with an opaque cookie id.

**Decision:** (b). AES-256-GCM gives confidentiality and integrity in one standard primitive, in one small module (`frontend/lib/auth/session.ts`, about 125 lines with the cookie helpers), with no new dependency to pin and audit; the key is SHA-256 of `kh_session:` plus `SESSION_SECRET` (at least 32 characters). The cookie is `HttpOnly; SameSite=Lax; Path=/`, `Secure` when `FRONTEND_PUBLIC_URL` is HTTPS, and lives 14 days like the refresh token (about 3 KB). Each session has a random id; logout puts it on an in-memory revocation list until it could have expired, so a kept copy of the cookie is refused. An expired access token is refreshed once by the API wrapper or, for pages, by `proxy.ts`, which writes the renewed cookie back; a failed refresh clears the cookie and answers 401. Cookie-authenticated writes must carry `Origin: FRONTEND_PUBLIC_URL` (login too, against login CSRF); bearer requests skip the check.

**Consequences:** No session store to run. The revocation list is per process: with several frontend instances, or after a restart, a copied cookie would work again until its refresh token expires; (c) with Redis is the step for a multi-instance deployment. The Drupal tokens of a logged-out session stay valid in Drupal until they expire (15 minutes / 14 days), but they never left the server. Two parallel requests that both refresh the same expired token race on Simple OAuth's refresh-token rotation; the loser clears the session (the user signs in again). Rare at a 15-minute token life; a per-session refresh lock fixes it if needed.

## API

<a id="d19"></a>

### D19: API v1 read side: how the BFF talks to Drupal

**Context:** S07 wraps Drupal JSON:API without changing access decisions, and some answers the contract needs are not in core JSON:API.

**Decision:**
- **Total count:** core JSON:API returns no collection count. The BFF uses `meta.count` if present; otherwise it derives the total from the last page, or counts with an id-only walk (one extra request per 50 matches). Fine at this scale; `jsonapi_extras` "include count" or Search API (D7) removes the walk.
- **401 vs 404 (D15):** Drupal answers 403 for every hidden item. The BFF returns 401 only when the caller is anonymous **and** the access reason says the item is restricted; any other 403 is 404 (fails closed, drafts stay hidden). This needs `knowledge_access` (S05) to deny published restricted items with a reason containing "restricted". Files: anonymous 403 is 401, signed-in 403 is 404.
- **Roles for raw bearer tokens:** needed only for `status=draft|any`. Read from Simple OAuth's `/oauth/debug`; on any failure the caller has no roles (403). The S06 session stores roles at login and skips the lookup.
- **Caching:** successful anonymous reads are `public, max-age=60`, authenticated ones `private, no-store`, every error `no-store`. `Vary: Cookie, Authorization` throughout.
- **Request context:** the request id travels to Drupal through `AsyncLocalStorage`, so the content functions that pages call keep their fixed signatures.

**Consequences:** The BFF depends on two CMS behaviours: `knowledge_access` gives a "restricted" access reason (D23), and `/oauth/debug` is reachable with reader and editor tokens (D24). If either breaks, the API fails closed: anonymous callers get 404 instead of 401, and bearer callers cannot use `status=any`.

<a id="d28"></a>

### D28: API v1 write side: validate in the BFF, decide in Drupal

**Context:** S08 writes must be validated in the BFF and in Drupal, and Drupal must stay the authority on permissions.

**Decision:**
- Every write goes to JSON:API with the caller's own token (session or bearer). The BFF checks the editor role only to fail fast (401/403); Drupal's entity, field and moderation access decide, which the tests also prove directly against JSON:API.
- One zod schema (`lib/api/write-schemas.ts`) validates in the browser form and in the handlers. References (category, image, PDF) are checked up front, so an unknown id is a 422 on the right field rather than a JSON:API 404; Drupal's own 422 violations are mapped back to the same field names.
- Tags: each name is looked up (case-insensitive, MariaDB collation plus a check in code) and created with the editor's token when missing (`create terms in tags`).
- The body is sanitised with the read-side allowlist before it is stored, and on every read the allowlist runs on the stored source (`value`), because Drupal's `filter_html` keeps the text of a removed `<script>` in `processed`.
- Uploads are buffered (at most 5 MB images, 10 MB PDFs, refused early from `Content-Length`), typed by magic bytes, sent to the JSON:API file-field upload endpoints, and image dimensions are read from the file headers (no image library).

**Consequences:** One extra lookup per referenced entity and per tag on write; fine at editorial volumes. An upload that is never attached stays a temporary file and Drupal's cron removes it.

<a id="d7"></a>

### D7: Server-side search with JSON:API filters

**Context:** The brief prefers server-side search and pagination.

**Decision:** Keyword search (CONTAINS on title and summary), category filtering and pagination run in Drupal through JSON:API filters, wrapped by `/api/v1`.

**Consequences:** No extra search service at this scale. As content grows, the next step is Search API with Solr or OpenSearch (relevance ranking, facets, full-text body search), behind the same `/api/v1` contract.

<a id="d31"></a>

### D31: API reference at `/api-docs` rendered on the server, not Swagger UI

**Context:** AC-S13-04 asks for a human-readable API reference that works offline. S13 first named Swagger UI.

**Options:** (a) Swagger UI from npm, (b) Redoc, (c) a small server-rendered page built from the same OpenAPI document.

**Decision:** (c). `frontend/app/api-docs/page.tsx` reads `lib/api/openapi.json` (the copy of `docs/openapi.yaml` that `/api/v1/openapi.json` serves) and renders operations, parameters, responses and schemas as plain HTML in the Visual Framework style. No client JavaScript, no new dependency, no external requests, and it passes the same axe checks as the rest of the site. The raw document stays at `/api/v1/openapi.json` for tools (Postman, code generators, Swagger Editor).

**Consequences:** No "try it out" button; the OpenAPI file in any external viewer covers that. The renderer handles the OpenAPI features this contract uses (refs, enums, `oneOf` with null, formats), not the whole specification.

## Frontend

<a id="d20"></a>

### D20: Frontend rendering: real status codes over Cache Components

**Context:** Next.js 16 with Cache Components sends a prerendered shell and commits to HTTP 200 before a page renders, so a missing item could not return 404 (AC-S09-08) and an outage could not return 503 (AC-S09-11). Every content page depends on the caller and the URL, so there is little static shell to gain.

**Decision:** Cache Components is off. Pages render on the server per request; `notFound()` runs before streaming, giving a real 404. A Proxy (`frontend/proxy.ts`) probes the CMS `/health` (result cached for 2s) before content pages render; when the CMS is down it answers 503 with the prerendered "temporarily unavailable" page. With `API_MOCK=1` the probe is skipped. The image optimiser is off (CMS images are served as-is with dimensions), which keeps sharp out of the image; the runtime stage is plain Alpine plus the Node binary (226 MB).

**Consequences:** No partial prerendering or partial prefetching. If the CMS fails between the probe and the render, the error page is shown with 500 instead of 503. Next step if page caching is needed: cache at the API layer (S07 already sends `Cache-Control` for anonymous responses), not in the page shell.

<a id="d29"></a>

### D29: Editor UI: real 403 via forbidden(), session handled before rendering

**Context:** S10 wants a VF 403 page with HTTP 403 for readers on `/editor/*`, a login redirect for anonymous visitors, and pages that know the user, while pages cannot set cookies once rendering starts (D20).

**Decision:**
- Readers get `forbidden()`, which renders `app/forbidden.tsx` with a real 403. It needs Next.js's experimental `authInterrupts` flag; the alternative was a 200 page that only says "forbidden".
- The Proxy (`proxy.ts`, Node runtime) refreshes an expired session for page requests and forwards the renewed cookie to the render, clears an unusable one, and redirects anonymous `/editor/*` requests to `/login?next=…` (303). The editor pages check the role again on the server; the API and Drupal check it a third time on every write (AC-S10-10).
- After sign-in, sign-out and a successful save the browser does a full navigation instead of a client-side route change, so the server-rendered header and pages never show a stale session. `?next=` accepts local paths only (no open redirect).
- The form is plain controlled-by-the-DOM HTML (textarea body, select, comma-separated tags, native radios at 24 px for WCAG 2.2 target size) validated with the S08 zod schema on blur and submit. A rich-text editor stays out of scope (S10 stretch), because making one accessible would take longer than the deadline allows.

**Consequences:** One experimental Next.js flag to watch on upgrades. In edit mode the current image can be kept, replaced or removed, but its alt text can only be changed together with a new upload, because the read contract does not expose the image's file id (an additive `featuredImage.id` in v1 would lift this).

<a id="d38"></a>

### D38: A nonce-based Content-Security-Policy and security headers, set by Next.js

**Context:** A review against a published set of front-end security rules (ai-security-rules) found one real gap: no Content-Security-Policy anywhere, and locally no security headers at all. The demo's Caddy added HSTS, `X-Frame-Options`, `nosniff` and a referrer policy, but nothing limited what a page could run. The body sanitiser (AC-S07-12) is the first defence against injected markup; a CSP is the second.

**Options:** (a) headers in Caddy only, (b) a static CSP in `next.config.ts` with `'unsafe-inline'` scripts (Next.js inlines its page data), (c) a CSP with a fresh nonce per request, set in `proxy.ts`, plus static headers in `next.config.ts`.

**Decision:** (c), spec S15. Every page is already rendered per request (D20), so a nonce costs nothing extra: `proxy.ts` puts a 128-bit nonce in the policy, Next.js adds it to its own scripts, and `'strict-dynamic'` lets those load their chunks. No `'unsafe-inline'` or `'unsafe-eval'` for scripts in production; `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`; images from this site and the CMS's public origin. `nosniff`, `X-Frame-Options: DENY`, a referrer policy and a `Permissions-Policy` go on every response, API included. HSTS stays at the HTTPS edge. zod runs in its `jitless` mode, because its probe for `new Function` is reported as a violation.

**Consequences:** Styles allow `'unsafe-inline'`: the overview positions its bands with inline custom properties, which a nonce cannot cover; the sanitiser removes style attributes from content, and style injection is a much smaller risk than script. A new third-party script or image host needs a policy change, and E2E-09 fails on any violation. The same check found two development-only advisories, fixed with a lockfile bump (`cross-spawn`, `minimatch`), and some in the docs toolchain (VitePress's `vite`, `esbuild`), which only affect the local preview server and wait for a VitePress upgrade. Their hardened `.npmrc` was considered and left out: only `esbuild` and `fsevents` run install scripts here, and blocking them would break the docs build.

## Operations and delivery

<a id="d8"></a>

### D8: Monitoring with Prometheus + Grafana

**Decision:** Prometheus scrapes the frontend's `/api/metrics`, blackbox probes of user paths, cAdvisor (container metrics) and mysqld-exporter (MariaDB). Grafana ships with three provisioned dashboards. Every service logs to stdout, and every service has a healthcheck except `mysqld-exporter`, whose distroless image has no shell to run one (Prometheus reports it as a target).

**Consequences:** Runs locally with no paid tooling. Prometheus evaluates the alert rules in `monitoring/prometheus/rules/`, which have promtool unit tests. There is no notification channel locally. Next step: Loki for log aggregation and an Alertmanager route.

<a id="d17"></a>

### D17: Synthetic probes as the runtime safety net

**Context:** Tests stop regressions before a merge; something also needs to show breakage at runtime.

**Decision:** Blackbox exporter probes the key user paths, including an "access guard" probe that expects 401 for a restricted item requested anonymously. The results are shown on the Grafana home dashboard, with alert rules.

**Consequences:** Grafana shows whether the platform works for users, not just whether containers run. Drupal has no native metrics; it is observed through probes, cAdvisor, MariaDB metrics and the BFF's upstream metrics.

<a id="d21"></a>

### D21: Observability and CI implementation choices

**Context:** S11 and S12 leave a few implementation choices open; each is a trade-off a reviewer may ask about.

**Decision:**
- **Metrics library:** `prom-client` 15.1.3, as named in S11. npm marks it deprecated in favour of `@prometheus-io/client`, which is still 0.x; switching is a later, mechanical change behind `frontend/lib/metrics.ts`. The registry lives on `globalThis` so Next.js module reloads cannot register a metric twice.
- **Route labels:** handlers pass their route template (`/api/v1/knowledge/[id]`), never the URL, so label cardinality stays bounded.
- **User-path probes are required:** `make smoke` and the observability suite fail unless `api_list` and `api_restricted_guard` pass, so a broken access guard stops the build, not just a dashboard panel.
- **AccessGuardBroken fires on any non-401**, not only on 200: a 200 is a leak, any other status means the guard contract changed. Both need a human.
- **ContainerRestarting** uses `changes(container_start_time_seconds[10m])`: cAdvisor has no restart counter.
- **Trivy from its pinned image**, not `aquasecurity/trivy-action`: fewer third-party actions with write access to the runner, and the same invocation works on any CI platform.
- **Publish after the stack tests** (`_publish.yml`), not inside `_component.yml`: an image that failed the stack suites is never pushed. Publishing rebuilds from the GitHub Actions layer cache of the scanned build.
- **Artifact attestations** (`actions/attest-build-provenance`) need a public repository or GitHub Enterprise Cloud. The repository is public, so they run; on a private repository the step is skipped, and BuildKit provenance and SBOM are still pushed with the image.

**Consequences:** `/api/v1` handlers record RED metrics with one call (`recordHttpRequest`) from their shared wrapper, and upstream calls go through `trackUpstream`.

<a id="d9"></a>

### D9: CI on GitHub Actions only

**Context:** Section 8 of the brief asks for a pipeline on GitHub Actions *and* GitLab CI/CD; its stack table says "GitHub Actions or GitLab CI/CD". The repository is hosted on GitHub; there is no GitLab project or runner.

**Decision:** Deliberately meet only half of that requirement. One pipeline, on GitHub Actions: lint, unit, build, Trivy scan, full-stack tests, push to GHCR. An earlier parallel GitLab pipeline was removed because it could never run here, so it was unverified code.

**Consequences:** No duplicated pipeline to keep in step. Porting is mechanical: reusable workflows become `include` + `extends`, path filters become `rules: changes:`, GHCR becomes the GitLab Container Registry, and the Trivy step already runs from a plain image (D21).

<a id="d16"></a>

### D16: Spec-driven, test-first delivery

**Context:** Work will be split across several parallel agents, and later changes (especially UI) must not silently break behaviour.

**Decision:** Every requirement in the brief has an ID, maps to a spec in `docs/specs/`, and is proven by tests that cite acceptance-criteria IDs. Tests are written from the ACs before or alongside the code. CI runs the full stack suite on every push.

**Consequences:** Some up-front cost in specs and harness, repaid by safe parallel work and a traceable answer to "how do you know it works?" in the review.

<a id="d30"></a>

### D30: Documentation site with VitePress on GitHub Pages

**Context:** The documentation is spread over the README, the decision log, diagrams, versions and thirteen specs. Reviewers and future maintainers need one place to read it, with diagrams rendered and a short summary up front.

**Options:** (a) VitePress, (b) MkDocs Material, (c) Astro Starlight.

**Decision:** (a). It renders the existing markdown in `docs/` in place: no copies, the files still read correctly on GitHub. It is Node-based like the rest of the repository (pinned, lockfile committed), and has built-in search. Mermaid diagrams are rendered by a small component that loads the library only on pages with a diagram (bundling it into every page, as `vitepress-plugin-mermaid` does, made the site slow to become interactive). A small markdown-it rule turns links that leave `docs/` (to code and config) into GitHub links, so the README is included as a page unchanged. The new pages are `docs/index.md` (a one-page summary of the architecture and decisions) and `docs/guide/` (one explainer per area). `.github/workflows/docs.yml` builds the site on every docs change, so a dead link fails the build, and deploys it from `main`.

**Consequences:** One more small Node package (`docs/package.json`). (b) is in maintenance mode, and (c) needs more setup for Mermaid. GitHub Pages needs a public repository (or a paid plan for a private one). The repository is public, so the site deploys from `main`; on a private copy the deploy job is skipped and the site is only built and checked.

<a id="d32"></a>

### D32: Optional public demo on one Lightsail instance behind Caddy

**Context:** The brief requires everything to run locally with no paid cloud services, and it does. A live URL is extra, for sharing the work; it must not change how the platform runs locally.

**Options:** (a) one VM running the same Compose file and published images, (b) managed services (ECS or App Runner, RDS, EFS), (c) Cloudflare Workers or Pages.

**Decision:** (a), on one AWS Lightsail instance (4 GB, flat price). `deploy/demo.sh` creates it, deploys a release tag and destroys it; nothing deploys automatically. The server runs `docker-compose.yml` plus `deploy/docker-compose.demo.yml`, which adds Caddy and removes every other published port. Caddy gets HTTPS certificates for an sslip.io host name derived from the IP, so no domain is needed, and serves three hosts: the site (with `/api/metrics` blocked and security headers added), only the public files of the CMS (no admin, no JSON:API), and Grafana for anonymous viewers. Secrets are generated on the server; the reader and editor logins are public on purpose, and a nightly cron job resets the content to the seed. SSH is open only to the address that created the instance.

**Consequences:** About 24 USD a month while it exists; `destroy` removes it. (b) would cost more and differ from what reviewers run locally; (c) cannot run Drupal or MariaDB. One VM is a single point of failure and has no backups, which is fine for a demo whose content resets nightly. Sign-in rate limiting is still missing, so the demo logins are throwaway accounts with no special rights.

<a id="d36"></a>

### D36: A dedicated accessibility suite with its own CI step and a published report

**Context:** axe ran only inside the E2E journeys: it covered whichever pages a journey happened to visit, at desktop width, threw away moderate and minor findings, and left no record. Accessibility is a stated requirement (WCAG 2.2 AA) and something reviewers will ask about, so it needs its own coverage, signal and evidence.

**Options:** (a) more axe calls inside the E2E journeys, (b) a hosted scanner (Pa11y Dashboard, Lighthouse CI server), (c) a separate Playwright suite with a page catalogue, its own CI step and a generated report.

**Decision:** (c). `tests/a11y/pages.ts` lists every page and state per role (23 today). `make test-a11y` audits each at desktop (1280 px) and phone (390 px) width with axe-core (WCAG 2.0, 2.1, 2.2, A and AA), and runs keyboard checks on the key pages: the skip link moves focus to `<main>`, every tab stop shows a visible focus indicator (the pixels around it change when it takes focus), focus never gets stuck, and nothing animates under reduced motion. Serious and critical violations fail; moderate and minor are warnings in the report. CI runs it as its own step, even when E2E failed, writes the report into the run summary and keeps it as an artifact for 30 days. `make a11y-report` copies a dated snapshot, tied to a commit, into the docs. The axe checks inside the E2E journeys stay.

**Consequences:** About 25 seconds more per CI run, and no new dependency (it reuses the pinned Playwright image and `@axe-core/playwright`). The docs snapshot is only as fresh as the last `make a11y-report`; CI holds the live result. Automated checks find only part of WCAG issues, so a screen-reader walkthrough and a manual checklist are still needed (listed in the guide). A new page needs a row in the catalogue, or it is not audited.

## Design and UX

<a id="d33"></a>

### D33: Demo logins shown on the sign-in page, only when configured

The public demo's reader and editor logins are listed on its sign-in page, from a `DEMO_ACCOUNTS` variable that only the demo sets; local stacks leave it empty and look unchanged. Only the `reader` and `editor` names are accepted, so it can't advertise the administrator. The same signal adds one line to the visitor welcome strip: the site is an assessment demo, with links to the documentation and the code.

<a id="d34"></a>

### D34: First-run tips: an inline welcome strip per role, hidden with a cookie

Each role gets a short welcome strip where its work starts, part of the page rather than a modal tour (in-context help beats up-front tutorials). Hiding it is a form post that sets a cookie, so it works without JavaScript and doesn't flash. The preference is per browser, not per account. Details: [First-run tips](guide/design-ux.md#first-run-tips).

<a id="d35"></a>

### D35: Branding inside the Visual Framework: a wordmark and category drawings

Keep the Visual Framework's type and colours and add two owned elements: a wordmark and one drawing per category, generated by the seed script. No new typeface, no stock imagery, no new dependency. Details: [Identity](guide/design-ux.md#identity).

<a id="d37"></a>

### D37: A gel-lane overview of published content on the home page

**Superseded by [D40](#d40).** The unfiltered home page shows published content as a gel: one lane per category, one band per item at its publish month. It is built from the same `/api/v1` listing with the person's own access, so a visitor never learns, even as a count, that restricted items or drafts exist. A category overview, a timeline and a tag map were tried on paper and dropped. HTML and CSS only, no chart library. Details: [Overview of published content](guide/design-ux.md#overview-of-published-content), spec S14.

<a id="d40"></a>

### D40: A category table replaces the gel-lane overview

**Context:** With the larger seed (D39) the D37 gel drew 36 to 72 bands across 19 months and six lanes. Every lane showed the same count, so the lanes said little about the mix of content. Recent items were scattered across rows. The bands added 42 tab stops before the results. On a phone the section was more than 1,100 px tall, and it stopped reading at 200 items. It no longer answered a first-time visitor's questions: what kinds of content are here, how much, and how recent.

**Options:** (a) A category table: one row per category with its count as a number and a bar, a 12-month activity strip, and its newest item. (b) A category × quarter heatmap table. (c) One stacked bar of category shares plus a "latest five" list.

**Decision:** (a). The chart is drawn inside a real table, so there is no separate picture and table to keep in step, and no hover caption. Counts come from `meta.total` of the person's own listing requests: the unfiltered listing, one request per category, and, for signed-in users only, one per category filtered to signed-in-only items. A visitor's numbers therefore never include signed-in-only items or drafts. The monthly strip reads only the newest items, up to 500. (b) cannot link a cell anywhere, because the API has no date filter, and it does not show the newest item. (c) repeats the first cards just below it and says little when categories are even. HTML and CSS only, no chart library.

**Consequences:** Fixed height whatever the number of items, and exact counts at any size. Up to 12 tab stops instead of 42, and no client script. The home page makes 7 small API requests for a visitor and 13 for a signed-in user, in parallel, instead of reading up to four pages of 50. Individual items no longer appear on a timeline; the cards and the listing's sort cover that. On a phone the monthly strip is left out. Details: [Overview of published content](guide/design-ux.md#overview-of-published-content), spec S16.
