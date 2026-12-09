# AGENTS.md — dx-content-platform

Context for any coding agent (Claude Code, Codex, Cursor, etc.) working in this repo. Read this first, then `docs/brief.md` (the full assessment brief), `docs/decisions.md` (decision log) and `docs/specs/README.md` (work packages, acceptance criteria, agent workflow). Specs are the source of truth for what to build; every acceptance criterion needs a test that carries its ID.

## What this is
A technical assessment for the EMBL-EBI role **Senior Solutions Architect – Digital Experience & AI (JR4667)**: a headless CMS and digital content platform. Reviewers will clone the repo and run it locally. **Deadline: submit first thing Thu 10 Dec 2026.** The review is Fri 11 Dec, followed by a 30-min call where every decision must be defended.

Reviewers are judging architecture and engineering judgement as much as features. A smaller, working, well-justified solution beats a broad, half-working one.

## Non-negotiables
1. **Clone and run with no manual steps:** `cp .env.example .env && docker compose up --build -d` must produce a fully working platform: Drupal installed from config, 20+ sample items, test users, frontend and monitoring all up. Any step that can't be automated must be documented in the README.
2. **Access control is enforced on the server.** The frontend only reflects permissions; it never decides them.
3. **No paid cloud services.** Everything runs locally.
4. **No secrets in git.** Only `.env.example`, with safe local-only defaults.
5. **Pin every version:** base images (exact tags), Composer and npm lockfiles committed, tool versions recorded.
6. **Every significant choice gets an entry in `docs/decisions.md`.**

## Stack
| Layer | Choice |
|---|---|
| CMS | Drupal 11, headless. JSON:API (core), Content Moderation (Draft/Published), Simple OAuth, custom module `knowledge_access` |
| Frontend | Next.js (React, App Router, TypeScript) + EMBL-EBI Visual Framework |
| API for consumers | Next.js route handlers at `/api/v1/*` (backend-for-frontend): versioned, OpenAPI-documented, consistent error shape. Drupal JSON:API stays internal |
| Database | MariaDB |
| Monitoring | Prometheus + Grafana (provisioned dashboard) + cAdvisor; `/health` endpoints; structured logs to stdout |
| CI/CD | GitHub Actions **and** GitLab CI: lint, test, build, image scan (Trivy), push to the registry (GHCR / GitLab Registry) |
| Tests | Vitest/Jest for frontend + API layer; role-based access tests against the running stack |

## Repo layout (target)
```
cms/                      Drupal: Dockerfile, composer.json/lock, config/sync/, scripts/ (init, seed)
  web/modules/custom/knowledge_access/
frontend/                 Next.js app: Dockerfile, app/, lib/api/, components/, tests/
monitoring/               prometheus.yml, grafana/provisioning/
docs/                     brief.md, decisions.md, openapi.yaml, architecture diagram
.github/workflows/        GitHub Actions
.gitlab-ci.yml
docker-compose.yml
.env.example
README.md
```

## Domain model: Knowledge Content
Fields: title*, summary* (long text), body* (rich text), featured image, category* (taxonomy), tags (taxonomy), author/content owner*, published date*, last updated (automatic), supporting document (PDF), access level* (public/restricted), publication status* (draft/published). `*` = mandatory.

Roles:
| Role | Can |
|---|---|
| Anonymous | View public, published content |
| Authenticated reader | View public + restricted published content |
| Content editor | Create, edit and publish Knowledge Content |
| Administrator | CMS admin only, separate from the frontend |

Unpublished content is never visible to anonymous users or readers, through any endpoint.

## Conventions
- **Docker:** multi-stage builds, separate build and runtime dependencies, non-root runtime user, `HEALTHCHECK` in every custom image, a `.dockerignore` per build context, layers ordered for cache hits.
- **Compose:** named volumes for DB and Drupal files, healthchecks, `depends_on: condition: service_healthy`, one internal network, only the needed ports published.
- **API errors:** one JSON shape for all errors (`{ "error": { "status", "code", "message", "details?" } }`) with correct HTTP codes (400/401/403/404/422/500).
- **Accessibility:** WCAG 2.2 AA. Semantic HTML, labelled form fields, errors announced, full keyboard use, visible focus.
- **Code:** TypeScript strict mode, ESLint + Prettier, Drupal coding standards (phpcs) for the custom module.
- **Commits:** small and conventional (`feat:`, `fix:`, `chore:`, `docs:`, `ci:`, `test:`). See "Git workflow" below.

## Git workflow (mandatory)
The Git history is part of the deliverable. Reviewers will read it.
1. **Commit step by step.** One logical, verified change per commit (e.g. "add content type config", then "add seed script"). Never let a large batch of uncommitted work pile up; if a working tree holds more than one logical change, split it before committing.
2. **Verify before committing.** Run the checks relevant to the change (lint, the affected tests, `make smoke` for stack changes). Don't commit broken states to `main`.
3. **Push after every commit on `main`** (`git push origin main`), so `origin/main` always matches local `main`. Spec branches (`spec/SXX-*`) are pushed too and merged to `main` with a fast-forward or rebase, so history stays linear.
4. **Sole author.** Every commit is authored by the repository owner only. **No `Co-Authored-By` trailers, no "Generated with" lines, no AI attribution** in commit messages or PR descriptions. The `commit-msg` hook in `.githooks/` rejects them; enable it once per clone with `git config core.hooksPath .githooks`.
5. **Never rewrite pushed history** (no force-push to `main`).
6. The remote is the private GitHub repository `carcruz/dx-content-platform`. Do not change its visibility.

## Definition of done (every step)
1. `docker compose down -v && docker compose up --build -d` works from a clean state.
2. Healthchecks pass for every service.
3. The behaviour is checked with real requests (curl or tests), including as anonymous, reader and editor wherever access is involved.
4. Lint and tests pass.
5. README and `docs/decisions.md` are updated if anything user-facing or architectural changed.

## Working style
- Plan before building. Propose the plan for one phase, wait for approval, then implement.
- Don't add scope beyond `docs/brief.md` without asking.
- When there's a trade-off, state it and record it in `docs/decisions.md` instead of choosing silently.
- If something can't be verified (e.g. a GitLab pipeline without a GitLab runner), say so plainly.

## Phases
1. **Foundation:** repo skeleton, Compose, Drupal image, content model + roles as config, automated install, seed data and users.
2. **Access + API:** `knowledge_access` module (node grants), OAuth, `/api/v1` with OpenAPI.
3. **Frontend:** Visual Framework listing, detail, search/filter/pagination, login, protected create/edit form with image upload.
4. **Ship:** CI (both platforms), monitoring, tests, README, fresh-clone verification.
