# How it was built

How the platform was planned and built: the requirements catalogue, the testing strategy and
one spec per work package (S01–S16). Each spec says what was expected and why, and its
acceptance criteria point to the tests that prove it. For how the system works today, read
the [guides](guide/how-it-works.md).

## The method

```mermaid
flowchart LR
  brief[Brief] --> req["Requirements<br/>R-API-03"] --> spec["Spec<br/>S07"] --> ac["Acceptance criterion<br/>AC-S07-04"] --> test["Test named<br/>[AC-S07-04] ..."]
```

1. Every requirement in the [brief](brief.md) got an ID and was mapped to the spec that
   delivers it ([requirements catalogue](specs/requirements.md)).
2. Each spec is one work package: scope, the paths it owns, dependencies, design notes and
   **acceptance criteria** written as checkable statements.
3. Tests were written from the acceptance criteria, before or alongside the code, and carry
   the criterion's ID in their name. `grep -r AC-S05-01` finds the requirement and its proof.
4. `scripts/check-traceability.sh` lists any criterion without a citing test.
5. Decisions made along the way were recorded in [Architecture decisions](decisions.md). Where a decision
   changed a spec (for example D22 superseding AC-S03-07), the spec says so.

## How AI was used

The code and documents were written with AI coding agents (Claude Code), directed and
reviewed by the author. The method above is what kept that honest:

- **The author owned the decisions.** The architecture, the stack, the access model and every
  trade-off in [Architecture decisions](decisions.md) were decided by the author. Agents proposed
  options; a decision was recorded only once it was accepted.
- **Specs before code.** Agents worked from one spec at a time, with the paths it owns and
  checkable acceptance criteria. [`AGENTS.md`](../AGENTS.md) is the standing context every
  agent read first: the non-negotiables, conventions and the definition of done.
- **Tests as the contract.** An agent's work counted as done only when the tests named after
  its acceptance criteria passed against the running stack, as anonymous, reader and editor.
  "It compiles" was never enough.
- **Small, verified commits.** Each logical change was checked (lint, tests, `make smoke` for
  stack changes) and committed on its own, so the history shows what changed and why.
- **Independent review.** Before submission a separate model reviewed the whole documentation
  against the code and the brief. Its findings were checked by hand and fixed, or recorded as
  known limitations.

What AI did not change: access control is enforced on the server, nothing is trusted from the
frontend, and every claim in these docs is meant to be checkable against the code or a test.
Ideas for AI features *in* the platform are in
[Running it for real](guide/operations.md#where-ai-fits-next).

## Where it stands

| | |
|---|---|
| Acceptance criteria | 128 |
| Proven by a test that cites them | 115 |
| Not cited by a test | 13: nine CI criteria (S12), checked by running the pipeline; three documentation criteria (S13), checked by review and the fresh-clone run; and AC-S03-07, superseded by D22 |

The [testing strategy](specs/testing-strategy.md) describes the test layers and the
regression rules. [Testing and CI/CD](guide/delivery.md) is the short version.

## Reading a spec

| Spec | Area | Guide |
|---|---|---|
| [S01](specs/S01-platform-compose.md) | Repository, Compose, environment, shared contracts | [How it works](guide/how-it-works.md) |
| [S02](specs/S02-cms-image-install.md) | Drupal image and automated install | [Content model and CMS](guide/content-model.md) |
| [S03](specs/S03-content-model.md) | Content type, taxonomies, workflow | [Content model and CMS](guide/content-model.md) |
| [S04](specs/S04-roles-users-seed.md) | Roles, users, seed data | [Content model and CMS](guide/content-model.md) |
| [S05](specs/S05-access-control.md) | Server-side access control | [Access control](guide/access-control.md) |
| [S06](specs/S06-authentication.md) | OAuth and the BFF session | [Authentication](guide/authentication.md) |
| [S07](specs/S07-api-read.md) | API: read, search, pagination | [The API](guide/api.md) |
| [S08](specs/S08-api-write.md) | API: create, update, upload | [The API](guide/api.md) |
| [S09](specs/S09-frontend-browse.md) | Frontend: listing, search, detail | [Frontend](guide/frontend.md) |
| [S10](specs/S10-frontend-auth-editor.md) | Frontend: sign-in and editor form | [Frontend](guide/frontend.md) |
| [S11](specs/S11-observability.md) | Metrics, probes, dashboards, logs | [Observability](guide/observability.md) |
| [S12](specs/S12-ci-cd.md) | CI/CD | [Testing and CI/CD](guide/delivery.md) |
| [S13](specs/S13-documentation.md) | Documentation | this site |
| [S14](specs/S14-frontend-overview.md) | Frontend: overview of published content (replaced by S16) | [Design and user experience](guide/design-ux.md#overview-of-published-content) |
| [S15](specs/S15-security-headers.md) | Security headers and Content-Security-Policy | [Frontend](guide/frontend.md#security-headers) |
| [S16](specs/S16-frontend-category-overview.md) | Frontend: category overview on the home page | [Design and user experience](guide/design-ux.md#overview-of-published-content) |

The [specs overview](specs/README.md) also describes how the work was scheduled: which
packages ran in parallel, and the definitions of ready and done.
