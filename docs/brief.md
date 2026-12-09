# Technical Coding Assessment — Senior Solutions Architect, Digital Experience & AI

> Source: `DX_Solutions_Architect_-_Technical_Coding_Assessment.docx` (EMBL-EBI, ref JR4667), converted to Markdown. Wording kept; formatting normalised.
> Note: the original document has no section 4 (it jumps from 3 to 5).

**Assignment:** Headless CMS and Digital Content Platform
**Completion window:** 2–3 working days
**Submission:** GitHub/GitLab repository
**Assessment type:** Hands-on development, solution architecture and DevOps

## 1. Introduction

As part of our recruitment process, we would like you to complete a practical technical assessment demonstrating your ability to design, develop, secure, deploy and maintain a modern digital platform.

The assessment focuses on practical software engineering, headless CMS architecture, frontend development, API integration, containerisation, CI/CD, monitoring and troubleshooting.

We are interested in understanding your technical expertise, architectural decisions, engineering standards and ability to deliver a complete, maintainable solution.

## 2. Assessment objectives

The assessment is designed to evaluate the following competencies:

- Solution architecture and API-first development.
- CMS and headless architecture.
- Frontend development.
- Application and API security.
- Docker image building and containerisation.
- GitHub Actions and GitLab CI/CD.
- Monitoring, logging and troubleshooting.
- Software engineering standards and automated testing.
- Accessibility and user-centred design.
- Technical documentation and decision-making.

## 3. Business scenario

An organisation wants to modernise its digital experience by introducing a centralised content management platform that supports multiple websites and applications.

The organisation publishes various types of information, including articles, news, events, policies, guidance documents and reports.

The platform should allow content editors to manage information centrally through a CMS, while end users can discover, search and access published content through a modern, accessible frontend application.

The solution must support reusable content APIs, secure content management, automated build and deployment processes, and appropriate monitoring capabilities.

The architecture should be scalable, secure, maintainable and capable of supporting additional digital channels in the future.

## 5. Technology stack

| Component | Technology |
|---|---|
| CMS | Drupal / WordPress |
| Frontend | React / Angular / Vue |
| Database | MySQL, MariaDB or PostgreSQL |
| API | JSON:API, REST or GraphQL |
| Containerisation | Docker |
| Local environment | Docker Compose |
| CI/CD | GitHub Actions or GitLab CI/CD |
| Container registry | GitHub/GitLab Container Registry or equivalent |
| Source control | GitHub/GitLab |
| OPTIONAL: Automated testing | Candidate's choice |

Additional libraries and frameworks may be used where appropriate. Candidates should document and justify their technology choices.

## 6. Functional requirements

### 6.1 Headless CMS

Create a CMS instance that acts as the central content management platform.

Create a custom content type called **Knowledge Content**.

| Field | Type | Mandatory |
|---|---|---|
| Title | Text | Yes |
| Summary | Long text | Yes |
| Description / Content body | Rich text | Yes |
| Featured image | Image | No |
| Category | Taxonomy | Yes |
| Tags | Taxonomy | No |
| Author / Content owner | Text or user reference | Yes |
| Published date | Date | Yes |
| Last updated date | Automatic | Yes |
| Supporting document | PDF attachment | No |
| Access level | Public / Restricted | Yes |
| Publication status | Draft / Published | Yes |

#### CMS requirements

- Configure the content type, fields and taxonomy.
- Support content creation, editing and publishing.
- Configure appropriate user roles and permissions.
- Expose content through reusable APIs.
- Support search, filtering and pagination.
- Implement public and restricted content access.
- Prevent unauthorised access to unpublished content.
- Provide at least 20 sample content items covering different categories and access levels.

The CMS must be designed to support multiple websites and applications consuming content through APIs.

### 6.2 Frontend

Create a modern accessible frontend application (if possible using EBI's [Visual Framework](https://stable.visual-framework.dev/)) that consumes content from the CMS.

#### Content listing page
Display published content with title, summary, featured image, category, author and published date.

#### Content details page
Allow users to view complete content, associated images, tags and supporting documents.

#### Search, filtering and pagination
Implement keyword search, category filtering, pagination, search result counts and appropriate empty-result messages.

Server-side search and pagination are preferred. Alternative approaches should be justified.

#### Content creation and editing
Create a protected frontend form that allows authorised users to create and edit content in the CMS.

The form should support:

- Appropriate content fields and image upload.
- Client-side and server-side validation.
- Success and error messages.
- Secure API submission.
- Appropriate permission checks.

#### Authentication and authorisation
Demonstrate at least three user access levels.

| User role | Permissions |
|---|---|
| Anonymous user | View public, published content |
| Authenticated reader | View public and authorised restricted content |
| Content editor | Create, edit and publish permitted content |

CMS administrator access should be managed separately.

Access control must be enforced on the server and must not rely solely on frontend restrictions.

### 6.3 API design and integration

The solution should demonstrate a well-designed API architecture supporting multiple consumers.

| Operation | Requirement |
|---|---|
| List content | Retrieve published content |
| Content details | Retrieve an individual content item |
| Search | Search content by keyword |
| Filter | Filter by category or other metadata |
| Pagination | Retrieve paginated results |
| Create | Create content as an authorised user |
| Update | Update content as an authorised user |
| Authentication | Secure protected API operations |

Candidates should demonstrate appropriate HTTP status codes, request validation, consistent error responses, API documentation, authentication, authorisation and API versioning considerations.

## 7. Docker and containerisation

The entire application must run locally using Docker and Docker Compose.

### 7.1 Docker image building

Provide Dockerfiles for the frontend and CMS application, along with any additional custom services.

The Dockerfiles should demonstrate:

- Multi-stage builds where appropriate.
- Optimised image sizes and layer caching.
- Versioned base images and reproducible builds.
- Separation of build-time and runtime dependencies.
- Non-root execution where appropriate.
- Secure configuration and dependency management.
- Appropriate `.dockerignore` configuration.
- Container health checks.

The candidate should demonstrate the ability to build and optimise custom application images rather than relying entirely on prebuilt images.

### 7.2 Docker Compose

Provide a working Docker Compose configuration containing all services required to run the platform.

| Service | Purpose |
|---|---|
| Drupal/WordPress | Headless CMS and API |
| React/Angular/Vue | Frontend application |
| Database | Persistent content storage |

The configuration should demonstrate service networking, persistent volumes, environment variables, health checks and appropriate service dependencies.

### 7.3 Local setup

Reviewers should be able to clone and start the project using commands similar to the following:

```
git clone <github-repository-url>
cd <project-directory>
cp .env.example .env
docker compose up --build -d
```

The candidate must document any additional initialisation steps.

The README should include application URLs, CMS administration URLs, monitoring URLs and local test credentials.

The application must not require paid cloud infrastructure or undocumented manual configuration.

## 8. CI/CD implementation

The candidate must demonstrate practical experience implementing automated build, test and deployment pipelines using GitHub Actions and GitLab CI/CD.

## 9. Documentation requirements

A comprehensive `README.md` file must be included in the GitHub repository.

The README should contain:

- Project overview and functionality.
- Technology stack and prerequisites.
- Local installation and Docker setup instructions.
- Environment variable configuration.
- Database initialisation and CMS configuration import.
- Sample content and test user credentials.
- Application, CMS and monitoring URLs.
- API documentation and example requests.
- Automated testing instructions.
- CI/CD pipeline explanation.
