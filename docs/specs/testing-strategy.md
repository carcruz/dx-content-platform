# Testing strategy

Goal: be able to change anything, UI included, and know within minutes whether something broke.
Tests are written **from the acceptance criteria, before or alongside the code**, never afterwards as decoration.

## Layers

| # | Layer | What it protects | Tool | Location | Runs |
|---|---|---|---|---|---|
| 1 | Static | Types, style, Dockerfile and config mistakes | tsc (strict), ESLint, Prettier, phpcs (Drupal standard), hadolint, `docker compose config`, `promtool check` | each package | pre-commit, CI `lint` job |
| 2 | Unit | Pure logic: JSON:API → API mapping, query building, validation schemas, error mapper | Vitest | `frontend/**/*.test.ts` | CI `unit` job, under 30s |
| 3 | Component | UI parts render the right states (empty, error, loading, a11y attributes) | Vitest + Testing Library | `frontend/**/*.test.tsx` | CI `unit` job |
| 4 | Contract | Every `/api/v1` response matches `docs/openapi.yaml` | Vitest + an OpenAPI response validator | `tests/contract/` | CI `stack` job |
| 5 | Integration (stack) | Access matrix and API behaviour against the real running Compose stack, through both `/api/v1` **and** Drupal JSON:API directly | Vitest (Node fetch) | `tests/integration/` | CI `stack` job |
| 6 | End-to-end | User journeys in a real browser, plus axe accessibility checks on every page visited | Playwright + `@axe-core/playwright` | `tests/e2e/` | CI `stack` job |
| 6a | Accessibility | axe on every page and state per role at two widths, plus keyboard checks; generated report (D36) | Playwright + `@axe-core/playwright` | `tests/a11y/` | CI `stack` job, own step |
| 7 | Visual regression (C) | Unintended layout or style changes | Playwright `toHaveScreenshot`, run only inside the pinned Playwright Docker image | `tests/e2e/visual/` | CI `stack` job, optional |
| 8 | Smoke | A freshly started stack is healthy and observable | Shell script: healthchecks, one API call per role, Prometheus targets up, Grafana dashboard present | `scripts/smoke.sh` | `make smoke`, end of CI, fresh-clone check |
| 9 | Drupal kernel (S) | `knowledge_access` grant logic in isolation | PHPUnit kernel tests (SQLite) | `cms/web/modules/custom/knowledge_access/tests/` | CI `cms-unit` job |

Layers 5 and 6 are the core of the regression safety net. Layer 5 proves the server enforces access no matter what the UI does. Layer 6 proves the UI still works for each role.

## Conventions

- **AC IDs in test names:** `it('[AC-S05-03] reader cannot see a restricted draft via JSON:API', ...)`. One AC can have several tests; every AC has at least one.
- **Expected-to-fail until implemented:** QA writes tests from ACs ahead of the feature using `it.fails(...)` (Vitest) or `test.fail()` (Playwright). They stay green while the feature is missing. When the feature lands, the test starts passing, `it.fails` turns red, and the implementer must flip it to `it(...)`. Nothing is silently forgotten.
- **Deterministic data:** seed content has fixed UUIDs and lives in `cms/scripts/seed/content.json`. Tests import that file instead of hard-coding counts, so the fixture is the single source of truth.
- **Tests that mutate data** (E2E create/edit, write API tests) use titles prefixed with `[test]` and a unique suffix. Read-side tests assert on seeded UUIDs and use filters that `[test]` items never match (`q=` seed keywords, specific categories), so ordering between suites does not matter. Afterwards `make test-stack` (and `make test`) runs `scripts/delete-test-content.sh`, which deletes every `[test]` item through Drush, drafts included, so the editor dashboard is left with seeded content only. The API has no DELETE, so this is a test-only path; `make clean-test-content` runs it on its own.
- **Clean-state runs:** `make test` runs `docker compose down -v` first. CI always starts from empty volumes.
- **No sleeps.** Wait on healthchecks (`docker compose up --wait`) and on Playwright locators.
- **Test users** come from `.env` (the same values as `.env.example` in CI): `reader`, `editor`, `admin`.

## The access matrix (core regression suite)

The full matrix lives in [S05](S05-access-control.md#access-matrix). It is generated as data:
`tests/integration/access-matrix.ts` holds an array of `{ subject, item, channel, expected }` rows, and one parametrised test runs every row.
Channels: `api-v1` (through the BFF) and `jsonapi` (Drupal directly). The `jsonapi` channel exists to prove enforcement does not depend on the BFF.

## E2E journeys (minimum set)

| ID | Journey | Roles |
|---|---|---|
| E2E-01 | Browse listing, search by keyword, filter by category, paginate, open detail, download PDF | anonymous |
| E2E-02 | Restricted item is not listed. Opening its direct URL asks the user to log in | anonymous |
| E2E-03 | Log in, see restricted items, no editor actions shown, `/editor/new` shows the 403 page | reader |
| E2E-04 | Create content with an image. Client validation errors are announced. Server rejection is shown. Success leads to the new item | editor |
| E2E-05 | Edit a published item to Draft: it disappears from the anonymous listing | editor + anonymous |
| E2E-06 | Log out: the session cookie is cleared and restricted items are no longer visible | reader |
| E2E-07 | Keyboard only: log in and submit the create form without a mouse; focus is always visible | editor |
| E2E-08 | Home overview: totals and per-category counts match what the role can read, category and newest links go through, monthly bars have a text equivalent, hidden once a search runs (S16) | anonymous + reader |
| E2E-09 | Pages, search, sign-in and the editor form work under the Content-Security-Policy with no violation (S15) | anonymous + editor |

Every page visited in E2E runs `expectNoA11yViolations(page)`, which fails on any `serious` or `critical` axe violation.

## Accessibility suite (D36)

`tests/a11y/` has its own Playwright config (`playwright.a11y.config.ts`) and runs with `make test-a11y`, in the same pinned image as E2E.

- `pages.ts` is the catalogue: every page and state per role. Add a row for each new page or state.
- `axe.spec.ts` audits each row at desktop (1280 px) and phone (390 px) width. Serious and critical violations fail. Moderate and minor ones are recorded as warnings.
- `keyboard.spec.ts` runs on the rows marked `keyboard`, with reduced motion requested: the skip link moves focus to `<main>`, every tab stop has a visible focus indicator (screenshot of the area with and without focus must differ), no keyboard trap, and no running animations.
- `report.ts` (global teardown) writes `tests/a11y-report/report.md` and `report.json`, even when tests fail. CI puts the Markdown in the run summary and uploads both as the `accessibility-report` artifact. `make a11y-report` copies it into `docs/guide/accessibility-results.md`.

## Make targets (owned by S01)

| Target | Does |
|---|---|
| `make up` | `docker compose up --build -d --wait` |
| `make reset` | `docker compose down -v`, then `make up` |
| `make lint` | every static check |
| `make test-unit` | Vitest in `frontend/` |
| `make test-stack` | contract + integration + E2E + accessibility against the running stack |
| `make test-a11y` | the accessibility suite alone, with its report |
| `make a11y-report` | `make test-a11y`, then copy the report into the docs |
| `make test` | `make reset`, lint, unit, stack, smoke |
| `make smoke` | `scripts/smoke.sh` |

## Regression rules

1. CI runs layers 1–6 and 8 on every push and pull request. Merging to `main` requires green.
2. Every bug fix adds a failing test first.
3. Changing an existing test's expectation needs a reason in the PR description, because that is a behaviour change.
4. Snapshot updates (layer 7) are reviewed as images in the PR, never blind `--update-snapshots`.
5. After any merge, Grafana's "Platform overview" must show every probe green (see S11). That is the runtime counterpart of the test suite.

## Harness tasks (Wave 0, QA lane)

- [x] `tests/package.json` with Vitest, Playwright, `@axe-core/playwright` and an OpenAPI validator, all pinned. Lockfile committed.
- [x] `tests/vitest.config.ts` (integration + contract) and `tests/playwright.config.ts` (`baseURL` from env, traces kept on failure).
- [x] `tests/support/`: `login(role)`, `apiClient(role)`, `jsonapiClient(role)` (gets an OAuth token directly from Drupal), `seed` import, `expectNoA11yViolations`.
- [x] First green test: `[AC-S01-01] every service reports healthy`.
- [x] `scripts/smoke.sh`, exiting non-zero on the first failure, with a readable message.
- [ ] Wave 1: matrix and E2E skeletons written with `it.fails` / `test.fail()`.
