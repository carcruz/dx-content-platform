---
title: At a glance
outline: [2, 2]
---

# Knowledge Hub at a glance

A headless content platform. Editors manage **Knowledge Content** (articles, news, events,
policies, guidance and reports) in **Drupal 11**. A **Next.js** frontend, built on the EMBL-EBI
Visual Framework, renders it for people. A versioned API, **`/api/v1`**, serves it to any other
website or app. **Prometheus and Grafana** watch the whole stack. It all starts from a clean
clone with one command:

```bash
cp .env.example .env && docker compose up --build -d --wait
```

## The shape of it

```mermaid
flowchart TB
  browser([Browser<br/>visitor, reader, editor])
  apps([Other apps and sites])
  admin([CMS administrator])
  subgraph platform [Docker Compose]
    fe[Next.js<br/>pages + /api/v1 BFF]
    cms[Drupal 11, headless<br/>content, roles, node grants]
    db[(MariaDB 11.4)]
    mon[Prometheus + Grafana]
  end
  browser -->|session cookie| fe
  apps -->|bearer token| fe
  admin -->|admin UI| cms
  fe -->|JSON:API with the user's token| cms
  cms --> db
  mon -.->|metrics and probes| fe
```

**The design in one sentence:** Drupal holds the content *and every access decision*. The
Next.js server is a thin backend-for-frontend (BFF) that turns Drupal into a stable public
contract and keeps OAuth tokens out of reach of page scripts: they travel only inside an
encrypted `HttpOnly` cookie that the browser stores but cannot read.

## Stack, and why each piece

| Layer | Choice | Why |
|---|---|---|
| CMS | Drupal 11, headless | JSON:API, Content Moderation, taxonomy, fine-grained permissions and config management are all in core. It is also the standard CMS at EMBL-EBI ([D1](decisions.md#d1--drupal-11-as-the-headless-cms-accepted)) |
| Access control | Custom module `knowledge_access` (node grants) | The rules apply wherever Drupal checks access: JSON:API, queries and files, not only in our API ([D3](decisions.md#d3--restricted-content-enforced-with-drupal-node-access-grants-accepted)) |
| Frontend and API | Next.js 16 (App Router, TypeScript strict) | Server rendering for pages, plus route handlers for a versioned `/api/v1` that hides Drupal's internals ([D2](decisions.md#d2--nextjs-as-frontend-and-backend-for-frontend-accepted)) |
| Auth | OAuth (Simple OAuth) behind the BFF, AES-256-GCM session cookie | No readable token in the browser, only an encrypted `HttpOnly` cookie. Drupal still sees the real user on every call ([D5](decisions.md#d5--authentication-flow-accepted), [D27](decisions.md#d27--bff-session-aes-256-gcm-cookie-with-node-crypto-revocation-in-memory-accepted)) |
| Database | MariaDB 11.4 LTS | The common pairing for Drupal ([D6](decisions.md#d6--mariadb-accepted)) |
| Monitoring | Prometheus, Grafana, blackbox, cAdvisor, mysqld-exporter | Free and local. Synthetic probes show whether the platform works *for users*, not just whether containers run ([D8](decisions.md#d8--monitoring-with-prometheus--grafana-accepted), [D17](decisions.md#d17--synthetic-probes-as-the-runtime-safety-net-accepted)) |
| CI/CD | GitHub Actions to GHCR | Lint, unit, build, Trivy scan, full-stack tests, then publish ([D9](decisions.md#d9--ci-on-github-actions-only-accepted), [D18](decisions.md#d18--monorepo-with-per-component-pipelines-and-images-accepted)) |

## Who can see what

| | Public, published | Restricted, published | Draft |
|---|---|---|---|
| Anonymous | yes | no (**401**: sign in) | no (**404**: hidden) |
| Reader | yes | yes | no (404) |
| Editor | yes | yes | yes, and can create, edit, publish |
| Administrator | Works in the Drupal admin only. The frontend refuses admin sign-ins | | |

The same answers hold if you skip the BFF and call Drupal's JSON:API directly. A test suite
proves it, row by row ([Access control](guide/access-control.md)).

## The three flows that matter

1. **Anonymous read.** The browser asks Next.js for a page. Next.js calls Drupal JSON:API with
   no token. Node grants filter the result to public, published items.
2. **Signed-in read.** The browser sends only an encrypted `HttpOnly` cookie. The BFF decrypts
   it, refreshes the OAuth token if needed, and calls Drupal *with that user's token*.
   Drupal decides.
3. **Editor write.** The BFF checks `Origin` (CSRF), validates the input with the same zod
   schema the form uses, and sanitises the HTML. It then writes through JSON:API with the
   editor's token. Drupal's entity, field, grant and moderation checks have the final say.
   ([Authentication](guide/authentication.md), [API](guide/api.md))

## Key decisions and their trade-offs

| Decision | Trade-off accepted |
|---|---|
| BFF in front of Drupal, JSON:API kept internal (D2) | An extra layer to maintain, in exchange for one stable, documented contract and server-side tokens |
| Access enforced by node grants in Drupal (D3) | Grants need a permissions rebuild on install (automated) |
| Restricted is 401, draft is 404 (D15) | The *existence* of restricted items is not secret; drafts stay invisible |
| Password grant, used only by the BFF (D5, D24) | Deprecated in OAuth 2.1. Authorization code + PKCE is the first follow-up; it changes the sign-in flow, not the API or the access rules |
| Session revocation in memory (D27) | Holds for one frontend instance. Redis is the step for several |
| Search via JSON:API filters (D7) | No relevance ranking or body search. Search API + Solr/OpenSearch fits behind the same contract |
| Two-state workflow, Draft and Published (D22) | Unpublishing is immediate, but a draft can't be staged behind a live version |
| Private PDFs, public images (D14) | A restricted item's image is reachable if someone knows its URL |
| Pages rendered per request, no Cache Components (D20) | Real 404/503 status codes instead of a prerendered 200 shell |
| One repo, per-component pipelines and images (D18) | Reviewers clone one thing. Splitting later is cheap |
| GitHub Actions only (D9) | No second pipeline that could never run here |

All 37 decisions with context and consequences: [Decision log](decisions.md).

## How we know it works

- **Spec-driven:** every brief requirement has an ID. Every acceptance criterion (`AC-S05-01`
  and so on) is proven by a test that carries the ID in its name ([Specs](specs/README.md)).
- **Layers:** static checks, unit and component tests, OpenAPI contract tests, an access
  matrix run against the live stack (through `/api/v1` *and* directly against Drupal),
  Playwright journeys with axe accessibility checks, Drupal kernel tests, and a smoke test.
- **CI:** every push to `main` builds the images, scans them with Trivy, starts the whole
  stack from `.env.example` exactly as a reviewer would, and runs every suite before anything
  is published ([Testing and CI/CD](guide/delivery.md)).
- **Persistence:** a slow test creates an item with an image and a PDF, runs
  `docker compose down` and `up`, and checks that all three are still served.
- **At runtime:** a blackbox probe asks for a restricted item anonymously every 15 seconds and
  expects 401. The `AccessGuardBroken` alert fires if it ever gets anything else
  ([Observability](guide/observability.md)).

## By the numbers

24 seed items across 6 categories · 3 test users · 8 containers · 3 Grafana dashboards ·
6 alert rules · 37 recorded decisions · every image, package and action pinned
([versions](versions.md)).

## What is deliberately not done (yet)

Authorization code + PKCE sign-in · shared session revocation · Search API with Solr or
OpenSearch · per-group restricted access · a rich-text editor · Loki for log search ·
alert notifications · a GitLab CI pipeline (D9). Before production: rate limiting on sign-in,
security headers, and a private metrics endpoint. Each is described, with the path to it, in
[Running it for real](guide/operations.md), which also covers the container images, scaling,
adding channels and sites, and where AI features fit.
