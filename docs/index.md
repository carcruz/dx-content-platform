---
title: Overview
outline: [2, 2]
---

# Knowledge Hub

Knowledge Hub is a headless content platform. Editors manage news, events, policies,
guidance, reports and research in **Drupal 11**. A **Next.js** frontend on the EMBL-EBI
Visual Framework shows the content to people, and a versioned API, **`/api/v1`**, serves it
to any other site or app. It was built for the EMBL-EBI assessment for *Senior Solutions
Architect – Digital Experience & AI*. This page explains how I approached the work and why I
made the main decisions. [At a glance](at-a-glance.md) has the same system as a one-page
reference.

## See it running

| | Where | Notes |
|---|---|---|
| **Live demo** | [3-222-86-86.sslip.io](https://3-222-86-86.sslip.io) | Sign in as `reader` / `reader-demo` or `editor` / `editor-demo`. Content resets to the seed every night at 03:00 UTC |
| **API reference** | [3-222-86-86.sslip.io/api-docs](https://3-222-86-86.sslip.io/api-docs) | Built from the OpenAPI document; the API itself is at `/api/v1` |
| **Monitoring** | [grafana.3-222-86-86.sslip.io](https://grafana.3-222-86-86.sslip.io) | Grafana, read-only, no sign-in |
| **Source code** | [github.com/carcruz/dx-content-platform](https://github.com/carcruz/dx-content-platform) | The Git history is part of the deliverable |
| **Container images** | [GitHub packages](https://github.com/carcruz?tab=packages&repo_name=dx-content-platform) | `ghcr.io/carcruz/dx-content-platform/{cms,frontend}`, built and scanned by CI |
| **This site** | [carcruz.github.io/dx-content-platform](https://carcruz.github.io/dx-content-platform/) | Rebuilt from `docs/` on every change |

The demo runs the released images with the same Compose file as a local install, on one small
AWS Lightsail server behind Caddy with a Let's Encrypt certificate
([D32](decisions.md#d32--optional-public-demo-on-one-lightsail-instance-behind-caddy-accepted)).
Only the public paths are open: the metrics endpoint, Drupal's admin login and its internal
JSON:API all return 404, and the CMS hostname serves images only. To run it yourself:

```bash
cp .env.example .env && docker compose up --build -d --wait
```

![The home page: search, category links and the overview of published content](screenshots/ux-home.png)

## How I worked: specs first, then code

I used **spec-driven development**. Before writing any code I wrote down what the platform had
to do and how I would prove it:

```mermaid
flowchart LR
  brief[Brief] --> req["Requirements<br/>R-API-03"] --> spec["Spec<br/>S07"] --> ac["Acceptance criterion<br/>AC-S07-04"] --> test["Test named<br/>[AC-S07-04] ..."]
```

1. **Requirements.** Every requirement in the [brief](brief.md) got an ID
   ([requirements catalogue](specs/requirements.md)).
2. **Architecture and decisions.** I chose the stack and the shape of the system first, and
   recorded each choice in the [decision log](decisions.md) with its context, the options
   and the consequences. There are 37 entries; each one is something I can defend.
3. **Specs.** I split the work into packages (S01–S14). Each spec lists the paths it owns,
   what it depends on, and **acceptance criteria** written as statements a test can check
   ([specs](specs/README.md)).
4. **Tests from the criteria.** Every test carries the ID of the criterion it proves, so
   `grep -r AC-S05-01` finds the requirement and its proof. A script lists any criterion
   without a test.
5. **One piece at a time.** Each change was verified and committed on its own, so the
   history reads as the plan being carried out.

This method is also what made it safe to build with AI coding agents. Each agent worked from
one spec with clear boundaries, and its work counted as done only when the tests named after
that spec passed against the running stack. [How it was built](how-it-was-built.md) describes
this in detail.

## The decisions that shaped it

**Drupal 11 as the CMS** ([D1](decisions.md#d1--drupal-11-as-the-headless-cms-accepted)).
Drupal is the CMS EMBL-EBI uses, and its core already has what this brief needs: JSON:API,
Content Moderation, taxonomies, fine-grained permissions and configuration management. I had
not built with Drupal before, so I chose an approach that keeps the risk low: the whole site
(content model, workflow, roles, OAuth scopes) is exported configuration in the repository,
and the install is automated, so every environment is built the same way and every change is
reviewable. Working in its ecosystem was one of the parts of this project I enjoyed most.

**MariaDB as the database** ([D6](decisions.md#d6--mariadb-accepted)). It follows from
Drupal: it is the database most Drupal sites run on, so it is the best documented and best
supported pairing.

**Access control inside Drupal**
([D3](decisions.md#d3--restricted-content-enforced-with-drupal-node-access-grants-accepted)).
Public, signed-in-only and draft content are enforced by a small custom module using Drupal's
node access grants. That means the rules hold wherever Drupal checks access, not only in the
API I wrote. The frontend only shows what the server has already decided.

**A backend-for-frontend in front of Drupal**
([D2](decisions.md#d2--nextjs-as-frontend-and-backend-for-frontend-accepted),
[D5](decisions.md#d5--authentication-flow-accepted),
[D27](decisions.md#d27--bff-session-aes-256-gcm-cookie-with-node-crypto-revocation-in-memory-accepted)).
I wanted the CMS to be as hard to reach as possible. Browsers and other apps only talk to
Next.js. It serves the pages and a documented, versioned API, and it keeps OAuth tokens on
the server, inside an encrypted cookie the browser cannot read. Drupal's JSON:API stays
internal, and every call still carries the real user's token, so Drupal makes the final
access decision.

**One repository**
([D18](decisions.md#d18--monorepo-with-per-component-pipelines-and-images-accepted)). All
services live in one repository so a reviewer clones one thing and starts everything with one
command, and a contract change lands on both sides at once. Each component still has its own
image and pipeline. For a larger project with separate teams, release cycles and more users, I
would split it into several repositories; that step is cheap from here.

**Built to be operated**
([D8](decisions.md#d8--monitoring-with-prometheus--grafana-accepted),
[D17](decisions.md#d17--synthetic-probes-as-the-runtime-safety-net-accepted),
[D9](decisions.md#d9--ci-on-github-actions-only-accepted)). Prometheus and Grafana watch the
stack, and synthetic probes check it the way a user would, including one that asks for
signed-in-only content anonymously every 15 seconds and raises an alert if it is not refused.
GitHub Actions builds, scans and tests every change against the full stack before an image is
published.

The [decision log](decisions.md) holds all 37 decisions, including the trade-offs I accepted
and what I would change for production.

## How it was built, stage by stage

The Git history shows the plan being carried out in this order. Each stage links to the
commit that started it.

| Stage | What was built |
|---|---|
| 1. [Plan](https://github.com/carcruz/dx-content-platform/commit/65af5a0) | Brief, decision log, requirements and specs. Then the Compose skeleton, the test harness and a first CI pipeline, before any feature |
| 2. [The API contract](https://github.com/carcruz/dx-content-platform/commit/6dc6164) | `/api/v1` types, errors and read endpoints, and the frontend listing and detail pages, built against a mock of the API while the CMS did not exist yet |
| 3. [Drupal](https://github.com/carcruz/dx-content-platform/commit/d357d54) | The CMS image with an automated install, node-grant access control, exported configuration, users and seed content, then the switch from the mock to the real CMS |
| 4. [Operations](https://github.com/carcruz/dx-content-platform/commit/93a67a3) | Metrics, probes, alert rules and dashboards; CI with image scanning and publishing. A GitLab pipeline was built and later dropped to keep one pipeline that actually runs (D9) |
| 5. [Sign-in and editing](https://github.com/carcruz/dx-content-platform/commit/c941c8c) | The encrypted session, sign-in and sign-out, create and edit with image and PDF uploads, and the editor screens |
| 6. [Documentation and hardening](https://github.com/carcruz/dx-content-platform/commit/c1f511e) | Architecture diagrams, this site, a persistence test across restarts, and a review of every decision against the code |
| 7. [Public demo](https://github.com/carcruz/dx-content-platform/commit/598a442) | A scripted deploy of the released images to AWS Lightsail, locked down behind Caddy |
| 8. [User experience](https://github.com/carcruz/dx-content-platform/commit/027a5c6) | The editor journey, first-run tips, the visual identity, an accessibility suite (WCAG 2.2 AA) and the overview of published content |

The packages in stages 2 to 5 ran as parallel lanes (API, frontend, CMS, operations) that met
at the contracts fixed in stage 1: the OpenAPI document, the seed data and the environment
variables.

## Where to read next

- [At a glance](at-a-glance.md): the architecture, who can see what, and the key trade-offs
  on one page.
- [How it works](guide/how-it-works.md) and the other guides: each part of the system.
- [Decision log](decisions.md): every decision with its context and consequences.
- [How it was built](how-it-was-built.md): the method, the specs and the role of AI.
- [README](readme.md): setup, environment, API examples, testing and CI/CD.
