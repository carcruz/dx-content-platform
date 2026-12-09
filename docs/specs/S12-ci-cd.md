# S12: CI/CD: GitHub Actions and GitLab CI

**Lane:** Ops · **Wave:** 1 (lint, unit, build, scan) → 3 (stack, publish) · **Depends on:** S01 · **Requirements:** R-CI-01, R-CI-02, R-QA-02, R-DOC-07, R-CMP-03

## Goal
Every push proves that the platform builds, is secure enough to ship, and still behaves as specified. Merges to `main` publish versioned images.

## Owns
`.github/workflows/`, `.github/CODEOWNERS`, `.gitlab-ci.yml`, `.gitlab/ci/`, `.hadolint.yaml`, `.trivyignore` (if any, each entry with a reason)

## Monorepo layout (D18)
One repository. Each deployable component gets its own pipeline and its own registry image, and is triggered only by changes to its own paths.

### Images
| Component | GHCR | GitLab Registry |
|---|---|---|
| CMS | `ghcr.io/<owner>/dx-content-platform/cms` | `$CI_REGISTRY_IMAGE/cms` |
| Frontend | `ghcr.io/<owner>/dx-content-platform/frontend` | `$CI_REGISTRY_IMAGE/frontend` |

- Every image carries the label `org.opencontainers.image.source=https://github.com/<owner>/dx-content-platform`. GHCR uses it to link the package to the repo, so the package inherits the repo's access settings and shows up on the repo page.
- Compose sets both `build:` and `image: ghcr.io/…/<component>:${IMAGE_TAG:-local}` for each component. The default (`up --build`) builds locally. `IMAGE_TAG=v1.0.0 docker compose pull && docker compose up -d` runs the published images.
- **Lockstep versioning:** a `vX.Y.Z` tag releases both images together, because they share the `/api/v1` contract and the seed data. Per-component tags (`cms-v…`) are the first step if they ever split (see D18).

### GitHub Actions files
| File | Trigger | Does |
|---|---|---|
| `ci.yml` | pull requests, pushes to `main`, `v*` tags | Orchestrator. A `changes` job (`dorny/paths-filter`, pinned by SHA) decides which components changed. It calls `_component.yml` once per changed component, runs `stack` when anything runtime-related changed (always on `main` and on tags), and finishes with `ci-ok` |
| `_component.yml` | `workflow_call` with inputs `component` and `context` | Reusable: lint, unit, build (BuildKit + GHA cache), Trivy scan; on `main` or a tag, push to GHCR with provenance and SBOM, then `actions/attest-build-provenance` |
| `_stack.yml` | `workflow_call` | Reusable: start the stack from the images just built, run `make test-stack` and `make smoke`, upload artifacts on failure |

Path filters:

| Filter | Paths |
|---|---|
| `cms` | `cms/**` |
| `frontend` | `frontend/**`, `docs/openapi.yaml` |
| `monitoring` | `monitoring/**` |
| `stack` | any of the above, plus `docker-compose.yml`, `tests/**`, `scripts/**`, `.env.example` |
| docs only | `docs/**` (except `openapi.yaml`) and `*.md`: lint only |

**Required-check gotcha:** if branch protection required each component's job directly, a skipped job (no changes in its paths) would leave the PR waiting forever. So the **only** required check is `ci-ok`. It runs with `if: always()` and fails if any needed job failed or was cancelled. Skipped jobs count as success.

`.github/CODEOWNERS` assigns `cms/`, `frontend/`, `monitoring/`, `.github/` and `docs/openapi.yaml` to owners. It's useful once there is a team, and the same file drives review routing in GitLab.

### GitLab CI layout
`.gitlab-ci.yml` includes `.gitlab/ci/cms.yml`, `.gitlab/ci/frontend.yml` and `.gitlab/ci/stack.yml`. Component jobs use `rules: changes:` with the same paths as the GitHub filters. Skipped jobs don't block merge requests in GitLab, so no aggregator job is needed.

## Pipeline (the same stages on both platforms)

| Stage | Jobs | Fails on |
|---|---|---|
| `lint` | ESLint, Prettier, tsc for `frontend` and `tests`. phpcs for custom modules. hadolint. `docker compose config`. Pinned-image check. promtool. Dashboard lint | any finding |
| `unit` | Vitest in `frontend` (with coverage report). PHPUnit kernel tests for `knowledge_access` | any failure |
| `build` | Build `cms` and `frontend` images with BuildKit layer cache (GHA cache / GitLab registry cache). Tag `sha-<short>` | build error |
| `scan` | Trivy image scan of both images, plus Trivy filesystem scan for lockfiles and secrets | CRITICAL or HIGH with a fix available |
| `stack` | `cp .env.example .env`, `docker compose up -d --wait` with the built images, then `make test-stack` and `make smoke`. On failure, upload the Playwright report, traces and `docker compose logs` | any failure |
| `publish` | Only on `main` and `v*` tags: push to GHCR / GitLab Registry as `sha-<short>`, `main`, and `vX.Y.Z` on tags. Generates a SBOM (Trivy CycloneDX) as an artifact | push error |
| `deploy` (documented) | Manual job: on a runner with Docker access, `docker compose pull && up -d --wait`, then `make smoke`. Shown as the deployment pattern; no hosted target (no paid cloud) | smoke failure |

- Actions are pinned by commit SHA in GitHub. Images used in CI are pinned by tag.
- Least-privilege tokens: `permissions: contents: read` by default, and `packages: write` only in `publish`.
- Concurrency: an older run on the same branch is cancelled.
- Branch protection (a ruleset) on `main` requires only `ci-ok` (see the gotcha above). It is documented in the README as a manual repo setting.

## Acceptance criteria
- **AC-S12-01** A pull request on GitHub runs `lint` → `unit` → `build` → `scan` → `stack`, and all are green on the final commit.
- **AC-S12-02** A deliberately failing test (in a throwaway branch) makes `stack` red, and the uploaded artifacts show the failure. Done once and linked in the README.
- **AC-S12-03** A push to `main` publishes both images to GHCR with `sha-` and `main` tags.
- **AC-S12-04** `.gitlab-ci.yml` passes `gitlab-ci-lint` (via the GitLab API, or `glab ci lint` if a GitLab project is available). A green run on a GitLab mirror is **verified only if a mirror exists**, and the README says plainly which is the case.
- **AC-S12-05** The `stack` job takes under 20 minutes.
- **AC-S12-06** No secret is printed in the logs. CI uses only the `.env.example` defaults, plus the registry token from platform secrets.
- **AC-S12-07** A pull request that touches only `frontend/` builds and scans only the frontend image (the CMS component job is skipped), and `ci-ok` is still green.
- **AC-S12-08** A docs-only pull request runs lint only, and `ci-ok` is green.
- **AC-S12-09** Both packages appear on the GitHub repo page, linked through the `org.opencontainers.image.source` label. `gh attestation verify oci://ghcr.io/<owner>/dx-content-platform/cms:main --repo <owner>/dx-content-platform` succeeds.
- **AC-S12-10** `IMAGE_TAG=main docker compose pull && docker compose up -d --wait` starts the stack from GHCR images, without building.

## Tasks
- [x] `ci.yml` (orchestrator plus `ci-ok`), `_component.yml` and `_stack.yml`; publishing gated on `main` or a tag (in `_publish.yml`, after `stack`: see D20).
- [x] `.gitlab-ci.yml` plus `.gitlab/ci/*.yml` with the same stages (docker:dind service, pinned). Structure checked offline (`scripts/check-gitlab-ci.mjs`); never run on a GitLab runner.
- [x] `CODEOWNERS`.
- [ ] Coordinate with S01: an `image:` tag with `${IMAGE_TAG:-local}` next to `build:` in Compose, and OCI labels in both Dockerfiles (S02, S09).
- [x] Trivy config. Fail threshold as above.
- [x] Artifact upload on failure.
- [ ] Document the pipeline and the branch protection in S13.
