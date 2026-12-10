# Requirements catalogue and traceability

Every requirement in `docs/brief.md` has an ID here. The **Spec** column says which work package delivers it. The acceptance criteria (ACs) in that spec prove it.
Priority: **M** = must (brief requirement), **S** = should (strongly implied, or our own standard), **C** = could (stretch).

## CMS (brief section 6.1)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-CMS-01 | Knowledge Content type with the 12 fields and mandatory flags from the brief | M | S03 |
| R-CMS-02 | Category and Tags taxonomies | M | S03 |
| R-CMS-03 | Content creation, editing and publishing | M | S03, S08 |
| R-CMS-04 | User roles and permissions | M | S04 |
| R-CMS-05 | Content exposed through reusable APIs | M | S07 |
| R-CMS-06 | Search, filtering and pagination | M | S07 |
| R-CMS-07 | Public and restricted content access | M | S05 |
| R-CMS-08 | Unpublished content protected from unauthorised access | M | S05 |
| R-CMS-09 | At least 20 sample items covering different categories and access levels | M | S04 |
| R-CMS-10 | Supports multiple websites and apps consuming content through APIs | M | S07, S06 |

## Frontend (brief section 6.2)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-FE-01 | Listing shows title, summary, featured image, category, author, published date | M | S09 |
| R-FE-02 | Detail shows full content, images, tags, supporting documents | M | S09 |
| R-FE-03 | Keyword search | M | S09 |
| R-FE-04 | Category filtering | M | S09 |
| R-FE-05 | Pagination | M | S09 |
| R-FE-06 | Search result counts | M | S09 |
| R-FE-07 | Empty-result messages | M | S09 |
| R-FE-08 | Search and pagination on the server (preferred) | S | S07, S09 |
| R-FE-09 | Protected form to create and edit content | M | S10 |
| R-FE-10 | Image upload | M | S08, S10 |
| R-FE-11 | Client-side and server-side validation | M | S08, S10 |
| R-FE-12 | Success and error messages | M | S10 |
| R-FE-13 | Secure API submission | M | S06, S08 |
| R-FE-14 | Permission checks | M | S05, S08, S10 |
| R-FE-15 | Uses the EMBL-EBI Visual Framework | S | S09 |
| R-FE-16 | Accessible (we target WCAG 2.2 AA) | M | S09, S10 |

## Authentication and authorisation (brief section 6.2)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-AUTH-01 | At least three access levels: anonymous, reader, editor | M | S04, S05 |
| R-AUTH-02 | CMS administrator access managed separately | M | S04 |
| R-AUTH-03 | Access control enforced on the server, never only in the frontend | M | S05, S08 |

## API (brief section 6.3)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-API-01 | List published content | M | S07 |
| R-API-02 | Content details | M | S07 |
| R-API-03 | Keyword search | M | S07 |
| R-API-04 | Filter by category or other metadata | M | S07 |
| R-API-05 | Paginated results | M | S07 |
| R-API-06 | Create as an authorised user | M | S08 |
| R-API-07 | Update as an authorised user | M | S08 |
| R-API-08 | Protected operations are authenticated | M | S06 |
| R-API-09 | Correct HTTP status codes | M | S07, S08 |
| R-API-10 | Request validation | M | S07, S08 |
| R-API-11 | Consistent error responses | M | S07 |
| R-API-12 | API documentation | M | S07, S13 |
| R-API-13 | Versioning considered | M | S07 |

## Docker and Compose (brief section 7)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-DOC-01 | Dockerfiles for the frontend, the CMS and any custom service | M | S02, S09 |
| R-DOC-02 | Multi-stage builds | M | S02, S09 |
| R-DOC-03 | Optimised image size and layer caching | M | S02, S09 |
| R-DOC-04 | Versioned base images, reproducible builds | M | S01, S02, S09 |
| R-DOC-05 | Build and runtime dependencies separated | M | S02, S09 |
| R-DOC-06 | Non-root runtime | M | S02, S09 |
| R-DOC-07 | Secure configuration and dependency management | M | S01, S12 |
| R-DOC-08 | `.dockerignore` per build context | M | S02, S09 |
| R-DOC-09 | Container healthchecks | M | S01, S02, S09 |
| R-CMP-01 | Compose runs every service the platform needs | M | S01 |
| R-CMP-02 | Networking, persistent volumes, env vars, healthchecks, dependencies | M | S01 |
| R-CMP-03 | Clone, `cp .env.example .env`, `docker compose up --build -d` works | M | S01, S12 |
| R-CMP-04 | No paid cloud, no undocumented manual steps | M | S01, S13 |

## CI/CD (brief section 8)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-CI-01 | GitHub Actions pipeline: build, test, deploy (push to registry) | M | S12 |
| R-CI-02 | GitLab CI pipeline: build, test, deploy (push to registry) | Dropped (D9) | – |

## Monitoring, logging, troubleshooting (brief sections 2 and 7.3)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-OBS-01 | Monitoring stack with URLs listed in the README | M | S11 |
| R-OBS-02 | Logging that supports troubleshooting | M | S11 |
| R-OBS-03 | Health endpoints for every service | M | S01, S11 |
| R-OBS-04 | Live "is it working" view: synthetic probes of key user paths, shown in Grafana | S | S11 |
| R-OBS-05 | Alert rules for service down, error rate and probe failure | S | S11 |
| R-OBS-06 | Logs searchable in Grafana (Loki) | C | S11 |

## Quality (brief sections 2 and 5)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-QA-01 | Automated tests (optional in the brief, mandatory for us) | M | testing-strategy |
| R-QA-02 | Regression safety: UI and API behaviour locked in by tests that run on every change | M | testing-strategy, S12 |
| R-QA-03 | Accessibility checked automatically (axe) | S | testing-strategy |
| R-QA-04 | Visual regression snapshots of key pages | C | testing-strategy |

## Documentation (brief sections 5 and 9)

| ID | Requirement | Pri | Spec |
|---|---|---|---|
| R-DOCS-01 | README with the 10 required sections | M | S13 |
| R-DOCS-02 | Technology choices documented and justified | M | S13 (decisions.md) |
| R-DOCS-03 | Architecture diagram | S | S13 |
