# How it was built

This appendix holds the working documents behind the platform: the requirements catalogue,
the testing strategy, and one spec per work package (S01–S13). They are the plan the code was
built from, kept for traceability. To understand the system itself, the
[guides](guide/how-it-works.md) are the better read.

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
5. Decisions made along the way went into the [decision log](decisions.md). Where a decision
   changed a spec (for example D22 superseding AC-S03-07), the spec says so.

## Where it stands

| | |
|---|---|
| Acceptance criteria | 117 |
| Proven by a test that cites them | 102 |
| Checked another way | 15: CI behaviour (S12) is checked by running the pipeline, documentation criteria (S13) by review, and one criterion (AC-S03-07) was superseded by D22 |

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

The [specs overview](specs/README.md) also describes how the work was scheduled: which
packages ran in parallel, and the definitions of ready and done.
