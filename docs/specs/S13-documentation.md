# S13: README, diagrams, API docs

**Lane:** Integrator · **Wave:** 3 (but each lane adds its notes as it goes) · **Depends on:** all · **Requirements:** R-DOCS-01..03, R-API-12, R-CMP-04

## Goal
A reviewer can clone, run, log in, explore and understand every decision without asking anyone.

## Owns
`README.md`, `docs/architecture.md` (Mermaid diagrams), `docs/decisions.md` (final pass), the `/api-docs` page in the frontend (server-rendered from the OpenAPI document, no CDN; see D31)

## README outline (brief section 9 is covered by sections 1–10)
1. Overview and features: what it does, with screenshots.
2. Architecture: a diagram and one paragraph per component; links to `docs/architecture.md` and `docs/decisions.md`.
3. Technology stack and prerequisites: versions from `docs/versions.md`; Docker ≥ X, 8 GB RAM.
4. Quick start: the four commands, the expected first-start time, and how to tell it is ready (`make smoke`).
5. Environment variables: a table of every variable, with its purpose and default.
6. Database initialisation and config import: what `init.sh` does on first start and on later starts; how to reset.
7. Sample content and test users: the credentials table; what each role can see (a short version of the S05 matrix).
8. URLs: frontend, CMS admin, API docs, OpenAPI JSON, Grafana, Prometheus.
9. API: endpoint summary, `curl` examples for each role (login cookie and bearer token), the error shape, the versioning policy.
10. Testing: the layers, `make test`, how to run one suite, where the reports go.
11. CI/CD: the stages, registries, what is verified where.
12. Monitoring and troubleshooting: dashboard tour, alerts, following a request by ID, common problems (port clash, slow first build, Apple Silicon).
13. Security notes: server-side enforcement, token handling, CSRF, file privacy, known trade-offs.
14. Limitations and next steps: Search API + Solr, PKCE, Loki, per-group restrictions, a rich text editor, multi-site.

## Acceptance criteria
- **AC-S13-01** Every command in the README works when copied and pasted on a clean machine (checked during the fresh-clone run).
- **AC-S13-02** Every URL in the README answers on a running stack (checked by `scripts/smoke.sh`).
- **AC-S13-03** Every requirement ID in `requirements.md` maps to at least one AC, and every AC ID appears in at least one test name (checked by `scripts/check-traceability.sh` in `make lint`).
- **AC-S13-04** `/api-docs` renders the OpenAPI document offline.

> Note: this spec first named Swagger UI for `/api-docs`. It was built as a server-rendered page instead (D31).
- **AC-S13-05** Every decision in `decisions.md` is Accepted or Superseded. None is left Proposed at submission.

## Tasks
- [x] Architecture diagrams: context, containers, and the request flow for an authenticated write.
- [x] `scripts/check-traceability.sh`.
- [x] README written section by section as lanes finish.
- [x] `/api-docs` page (AC-S13-04).
- [x] Fresh-clone verification: clone into a temp directory, follow the README word for word, then `make smoke`.
