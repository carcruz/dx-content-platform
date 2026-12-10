# Specs: delivery plan, work packages and agent workflow

This folder is the single source of truth for **what** gets built and **how we know it works**.
`docs/brief.md` says what the client asked for. `docs/decisions.md` says why we chose what we chose.
These specs turn both into work packages that one agent (or person) can pick up, build and prove.

## How the documents fit together

```
docs/brief.md ──► requirements.md ──► S01…S15 specs ──► acceptance criteria (AC-*) ──► tests
 (client ask)      (R-* IDs,           (work packages,     (Given/When/Then,            (cite AC IDs
                    traceability)       tasks, ownership)    one test each)               in their names)
```

- **requirements.md**: every requirement in the brief gets an ID (`R-API-03`) and maps to the spec that delivers it.
- **testing-strategy.md**: the test layers, tools, conventions and the rules that stop regressions.
- **S01–S15**: one spec per work package. Each one has its scope, owned paths, dependencies, acceptance criteria and a task checklist.

**Traceability rule:** every acceptance criterion has an ID like `AC-S07-04`. The test that proves it carries that ID in its name, for example `it('[AC-S07-04] returns 422 for an unknown category')`. `grep -r "AC-S07-04"` then finds the spec line and its proof. An AC without a test is not done.

## Work packages

| Spec | Title | Lane | Wave | Depends on | Status |
|---|---|---|---|---|---|
| [S01](S01-platform-compose.md) | Repo, Compose, env and shared contracts | Integrator | 0 | – | Done |
| [S02](S02-cms-image-install.md) | Drupal image and automated install | CMS | 1 | S01 | Done |
| [S03](S03-content-model.md) | Knowledge Content model and workflow | CMS | 1 | S02 | Done |
| [S04](S04-roles-users-seed.md) | Roles, users and seed data | CMS | 1 | S03 | Done |
| [S05](S05-access-control.md) | Server-side access control (`knowledge_access`) | CMS | 1 | S04 | Done |
| [S06](S06-authentication.md) | Authentication (OAuth + BFF session) | API | 2 | S02, S07 | Done |
| [S07](S07-api-read.md) | API v1: read, search, filter, pagination | API | 1 | S01 (contract) | Done |
| [S08](S08-api-write.md) | API v1: create, update, upload | API | 2 | S06, S07 | Done |
| [S09](S09-frontend-browse.md) | Frontend: listing, search, detail | Frontend | 1 | S01 (contract) | Done |
| [S10](S10-frontend-auth-editor.md) | Frontend: login and editor form | Frontend | 2 | S06, S08, S09 | Done |
| [S11](S11-observability.md) | Observability: Prometheus, Grafana, logs | Ops | 1 | S01 | Done |
| [S12](S12-ci-cd.md) | CI/CD: GitHub Actions | Ops | 1→3 | S01 | Done |
| [S13](S13-documentation.md) | README, diagrams, API docs | Integrator | 3 | all | Done |
| [S14](S14-frontend-overview.md) | Frontend: overview of published content | Frontend | 3 | S07, S09 | Replaced by S16 |
| [S15](S15-security-headers.md) | Security headers and Content-Security-Policy | Frontend | 3 | S06, S09 | Done |
| [S16](S16-frontend-category-overview.md) | Frontend: category overview on the home page | Frontend | 3 | S07, S09 | In progress |
| [Testing](testing-strategy.md) | Test harness and cross-cutting suites | QA | 0→3 | S01 | Done |

Status values: **Ready** (can start), **Blocked** (waiting on a decision or dependency), **In progress**, **In review**, **Done** (all ACs proven by passing tests and merged).

## Waves: what can run in parallel

The first hour is serial on purpose. Parallel agents only work if the shared contracts (ports, env vars, service names, API shape, seed data) are fixed before anyone starts, so that nobody invents them twice.

**Wave 0 (serial, one agent, about 2h): contracts and harness**
- S01 in full: repo skeleton, Compose skeleton, `.env.example`, Makefile, and `docs/openapi.yaml` v1 draft (from S07/S08).
- Seed fixture `cms/scripts/seed/content.json` with fixed UUIDs (data only, from S04).
- Test harness scaffolding from testing-strategy.md: `tests/` package, Vitest and Playwright configs, `make test` targets, one green smoke test.
- CI skeleton: lint and unit jobs only.

**Wave 1 (parallel, up to 4 lanes)**

| Lane | Specs | Works against |
|---|---|---|
| CMS | S02 → S03 → S04 → S05 | real Drupal in Compose |
| API | S07 | recorded Drupal JSON:API fixtures, then the real CMS once S04 lands |
| Frontend | S09 | in-process mock of the API layer serving the seed fixture (`API_MOCK=1`) |
| Ops | S11, S12 (build and scan jobs) | Compose stack |
| QA | access matrix, contract suite, E2E skeletons from ACs, marked as expected-to-fail | spec ACs |

**Wave 2 (parallel, 2–3 lanes):** S06 auth, S08 write API, S10 editor UI. QA turns on the expected-to-fail tests as features land.

**Wave 3 (serial, integrator):** S12 full stack-test job, S13 docs, fresh-clone verification, tag release.

Recommended cap: **4 concurrent agents.** Beyond that, merge conflicts and review time cost more than the parallelism saves.

## Rules for parallel agents

1. **One spec per agent, one branch per spec**: `spec/S07-api-read`. Use a git worktree per agent so working trees never collide.
2. **Stay inside your owned paths** (listed in each spec). Need a change outside them? Raise it with the integrator, don't make it.
3. **Shared files have one owner.** `docker-compose.yml`, `.env.example`, `Makefile`, `README.md`, `docs/decisions.md` and `docs/openapi.yaml` belong to the integrator. Other lanes propose changes in their PR description, or as an isolated hunk the integrator reviews.
4. **Contracts change only through the integrator.** A change to `openapi.yaml`, env var names, ports or seed fixture UUIDs is a contract change. It needs a decision entry and a notice to every lane.
5. **Merge to `main` only when green**: lint, unit, and the stack suites that exist so far. Rebase on `main` before merging.
6. **A bug fix always comes with a test that failed before the fix.**

## Definition of Ready (before an agent starts a spec)
- [ ] Dependencies are Done, or a mock or contract for them exists.
- [ ] Every open decision the spec depends on is Accepted in `docs/decisions.md`.
- [ ] Every AC is testable: it names a concrete request or action and an observable result.

## Definition of Done (before a spec is marked Done)
- [ ] Every AC has a test whose name carries its ID, and the test passes in CI.
- [ ] `make reset && make test` passes from a clean state (`docker compose down -v`).
- [ ] Healthchecks are green for every service.
- [ ] Lint passes (ESLint, Prettier, tsc, phpcs, hadolint as relevant).
- [ ] Grafana still shows every target up (`make smoke` checks it).
- [ ] Docs and decisions are updated when behaviour or architecture changed.
- [ ] The task checklist in the spec is fully ticked.

## Agent briefing template

Paste this into a new agent session, replacing the placeholders in angle brackets:

```
You are implementing spec <SXX> in the dx-content-platform repo.
Read, in order: AGENTS.md, docs/specs/README.md, docs/specs/testing-strategy.md,
docs/specs/<SXX-file>.md, and every spec listed under "Depends on".
Work on branch spec/<SXX-slug> in your own worktree.
Only modify the paths listed under "Owns" in the spec. If you need anything else,
stop and report it instead of changing it.
Write the tests for each AC first (test name must include the AC ID), see them fail,
then implement. Finish when every AC test passes and the Definition of Done holds.
Report: ACs proven (with test names), anything skipped, any contract change you need.
```

## Decisions shaping the work

All accepted on 2026-12-09 and recorded in `docs/decisions.md`.

| ID | Question | Decision |
|---|---|---|
| D5 | OAuth flow | Password grant through the BFF, token kept on the server. PKCE documented as the next step |
| D10 | Drupal web server | Single `php:8.3-apache` image on port 8080, non-root |
| D11 | Restricted granularity | One restricted level, visible to every authenticated reader |
| D12 | Editor scope | Editors can edit all Knowledge Content |
| D13 | Content owner field | Mandatory text field `field_content_owner` (team or person). Node author (uid) is kept for audit |
| D14 | File privacy | Supporting PDFs on `private://`, downloaded through the BFF. Featured images on `public://` (trade-off documented) |
| D15 | Status codes for hidden content | Restricted to anonymous: 401. Drafts to non-editors: 404 |
