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

## Stack

Why each piece was chosen is on the [Overview](index.md#the-decisions-that-shaped-it). The
[key decisions](decisions.md#key-decisions) table lists the main trade-offs.

| Layer | Choice | Decision |
|---|---|---|
| CMS | Drupal 11, headless | [D1](decisions.md#d1) |
| Access control | Custom module `knowledge_access` (node grants) | [D3](decisions.md#d3) |
| Frontend and API | Next.js 16 (App Router, TypeScript strict) | [D2](decisions.md#d2) |
| Auth | OAuth (Simple OAuth) behind the BFF, AES-256-GCM session cookie | [D5](decisions.md#d5), [D27](decisions.md#d27) |
| Database | MariaDB 11.4 LTS | [D6](decisions.md#d6) |
| Monitoring | Prometheus, Grafana, blackbox, cAdvisor, mysqld-exporter | [D8](decisions.md#d8), [D17](decisions.md#d17) |
| CI/CD | GitHub Actions to GHCR | [D9](decisions.md#d9), [D18](decisions.md#d18) |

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

## By the numbers

72 seed items across 6 categories · 3 test users · 8 containers · 3 Grafana dashboards ·
6 alert rules · every image, package and action pinned
([versions](versions.md)).

## What is deliberately not done (yet)

Authorization code + PKCE sign-in · shared session revocation · Search API with Solr or
OpenSearch · per-group restricted access · a rich-text editor · Loki for log search ·
alert notifications · a GitLab CI pipeline (D9). Before production: rate limiting on sign-in,
CSP violation reporting, and a private metrics endpoint. Each is described, with the path to it, in
[Running it for real](guide/operations.md), which also covers the container images, scaling,
adding channels and sites, and where AI features fit.
