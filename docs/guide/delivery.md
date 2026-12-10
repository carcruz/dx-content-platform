# Testing and CI/CD

## Spec-driven, test-first

Every requirement in the brief has an ID (`R-API-03`) and maps to a spec (`S07`). Every spec
has acceptance criteria (`AC-S07-04`). **Every acceptance criterion is proven by a test that
carries its ID in its name**, so `grep -r AC-S07-04` finds the requirement and its proof.
`scripts/check-traceability.sh` reports any criterion without a test
([D16](../decisions.md#d16--spec-driven-test-first-delivery-accepted)). 111 of 124 criteria
are cited by a test. The other 13 are CI and documentation criteria, checked by running the
pipeline and reading the docs, plus one criterion superseded by a decision
([How it was built](../how-it-was-built.md#where-it-stands)).

How the pieces fit: [Specs overview](../specs/README.md) · [Requirements](../specs/requirements.md) ·
[Testing strategy](../specs/testing-strategy.md).

## Test layers

| Layer | Protects | Tool | Command |
|---|---|---|---|
| Static | types, style, Dockerfiles, compose, Prometheus config, pinned images, no secrets | tsc, ESLint, Prettier, hadolint, actionlint, promtool | `make lint` |
| Unit and component | mappers, schemas, session crypto, metrics, UI states | Vitest, Testing Library | `make test-unit` |
| Contract | every `/api/v1` response matches `openapi.yaml` | Vitest + ajv | `make test-integration` |
| Integration | the access matrix (via the BFF **and** Drupal directly), auth, writes, CMS install, observability | Vitest against the live stack | `make test-integration` |
| End-to-end | journeys for each role, with axe accessibility checks on every page | Playwright, in its pinned Docker image | `make test-e2e` |
| Accessibility | axe on every page and state, per role, at desktop and phone width; keyboard checks (skip link, visible focus, no trap, reduced motion). Report in the run summary ([D36](../decisions.md#d36--a-dedicated-accessibility-suite-with-its-own-ci-step-and-a-published-report-accepted)) | Playwright + axe-core, in the same image | `make test-a11y` |
| Drupal | the grant logic in isolation; Drupal coding standards | PHPUnit kernel tests, phpcs (in the CMS dev image) | part of `make test-integration` |
| Smoke | health, Prometheus targets, probes, dashboards | `scripts/smoke.sh` | `make smoke` |

`make test` runs all of it from a clean state (`down -v` first). Stack tests use the seed
fixture's fixed UUIDs, and tests that write data use `[test]`-prefixed titles, so the order
suites run in doesn't matter.

## Pipeline

[`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) runs on every pull request and every push to `main`:

```mermaid
flowchart LR
  ch[changes<br/>path filters] --> lint[lint<br/>repo-wide]
  ch --> cms[cms component<br/>lint, unit, build, Trivy]
  ch --> fe[frontend component<br/>lint, unit, build, Trivy]
  cms --> stack[stack<br/>full stack from .env.example<br/>integration + E2E + smoke]
  fe --> stack
  stack --> pub[publish<br/>GHCR, SBOM, provenance<br/>main and v* tags only]
  lint --> ok{{ci-ok}}
  stack --> ok
  pub --> ok
```

- **Path-filtered components on pull requests:** a frontend-only change doesn't rebuild the CMS
  image. Pushes to `main` and tags always run everything. Skipped jobs would block a required
  check, so `ci-ok` aggregates every job into one status, which is the check to require if
  branch protection is turned on. It isn't on today: the history was built by pushing verified
  commits straight to `main`
  ([D18](../decisions.md#d18--monorepo-with-per-component-pipelines-and-images-accepted)).
- **The stack job is the reviewer's experience:** it starts from `.env.example` with empty
  volumes, exactly like `docker compose up`. Logs and Playwright traces are uploaded on failure.
- **Publish only after the stack passes**, so an image that failed the tests is never pushed.
  Images go to `ghcr.io/carcruz/dx-content-platform/{cms,frontend}`, tagged `sha-…`, `main`
  and `vX.Y.Z`, with SBOM and provenance.
- **Why GitHub Actions only:** the brief asks for GitHub Actions and GitLab CI. The repository
  lives on GitHub, and a second pipeline that could never run here would be unverified code.
  Porting to GitLab CI is mechanical
  ([D9](../decisions.md#d9--ci-on-github-actions-only-accepted)).

## Supply chain

- Exact versions for every base image, package (lockfiles committed) and GitHub Action (pinned
  by commit SHA). Full list: [Pinned versions](../versions.md).
- Trivy scans each image and the lockfiles, and fails on fixable CRITICAL or HIGH findings.
- Least-privilege tokens: `contents: read` by default, `packages: write` only for publishing.
- Non-root containers, multi-stage builds, runtime images without compilers.
- `.env.example` holds local-only values. OAuth keys are generated at first start into a volume.

## Deployment

A release is a pair of images in the registry. Any host with Docker runs them:

```bash
IMAGE_TAG=v1.2.0 docker compose pull && docker compose up -d --wait && make smoke
```

The public demo runs exactly this on one small server, through `deploy/demo.sh`
([The public demo](operations.md#the-public-demo)). This documentation site is built and
deployed by its own workflow (`docs.yml`). Images, Compose and what changes for production:
[Running it for real](operations.md).

Spec: [S12](../specs/S12-ci-cd.md).
