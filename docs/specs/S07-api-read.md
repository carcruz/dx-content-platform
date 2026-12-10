# S07: API v1: read, search, filter, pagination

**Lane:** API · **Wave:** 1 · **Depends on:** S01 (contract) · **Requirements:** R-API-01..05, R-API-09..13, R-CMS-05, R-CMS-06, R-CMS-10, R-FE-08

## Goal
A stable, versioned and documented read API that hides Drupal's JSON:API shape from every consumer.

## Owns
`frontend/app/api/v1/knowledge/` (GET handlers), `frontend/app/api/v1/categories/`, `frontend/app/api/v1/tags/`, `frontend/app/api/v1/files/`, `frontend/lib/api/` (Drupal client, mappers, error mapper, schemas), `frontend/app/api/health/`; contributes the read paths to `docs/openapi.yaml` through the integrator

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/knowledge` | optional | List, search, filter, paginate |
| GET | `/api/v1/knowledge/{id}` | optional | Detail (`id` = Drupal UUID) |
| GET | `/api/v1/categories` | none | All categories `{id, name}` |
| GET | `/api/v1/tags` | none | All tags `{id, name}` |
| GET | `/api/v1/files/{id}` | optional | Streams a private file if the caller has access |
| GET | `/api/v1/openapi.json` | none | The contract itself |

### Query parameters for `GET /knowledge`
| Param | Type | Default | Rules |
|---|---|---|---|
| `q` | string | – | 2–100 characters. Matched case-insensitively against title and summary (D7) |
| `category` | uuid | – | must be an existing category, otherwise 422 |
| `tag` | uuid | – | optional |
| `accessLevel` | `public` / `restricted` | – | filter within what the caller may see |
| `status` | `published` / `draft` / `any` | `published` | `draft` and `any` need the editor role, otherwise 403 |
| `sort` | `-publishedAt`, `publishedAt`, `title`, `-title`, `-updatedAt` | `-publishedAt` | |
| `page` | int ≥ 1 | 1 | beyond the last page: 200 with empty `data` |
| `pageSize` | int 1–50 | 10 | |

Unknown params are rejected with 400. Values of the wrong type or out of range give 400 with `details` per field.

### Response shapes
```json
// GET /api/v1/knowledge
{
  "data": [KnowledgeSummary],
  "meta": { "total": 54, "page": 1, "pageSize": 10, "totalPages": 6 },
  "links": { "self": "...", "next": "...", "prev": null }
}

// KnowledgeSummary
{
  "id": "uuid", "title": "…", "summary": "…",
  "category": { "id": "uuid", "name": "Research" },
  "contentOwner": "Data Services Team",
  "publishedAt": "2026-03-14", "updatedAt": "2026-11-02T10:31:00Z",
  "accessLevel": "public", "status": "published",
  "featuredImage": { "url": "…", "alt": "…", "width": 1200, "height": 630 } | null
}

// GET /api/v1/knowledge/{id}  ->  { "data": KnowledgeDetail }
// KnowledgeDetail = KnowledgeSummary plus:
{
  "body": "<sanitised HTML>",
  "tags": [{ "id": "uuid", "name": "…" }],
  "supportingDocument": { "url": "/api/v1/files/{id}", "filename": "…", "sizeBytes": 123456 } | null
}

// Every error
{ "error": { "status": 404, "code": "not_found", "message": "Content not found", "details": [] } }
```

### Error codes
`bad_request` (400) · `authentication_required` (401) · `invalid_credentials` (401) · `forbidden` (403) · `admin_use_cms` (403) · `not_found` (404) · `method_not_allowed` (405) · `payload_too_large` (413) · `unsupported_media_type` (415) · `validation_failed` (422) · `upstream_unavailable` (503) · `internal_error` (500)

### Cross-cutting rules
- **Versioning:** the major version is in the path. Additive changes stay in v1. A breaking change becomes `/api/v2`, and v1 then sends `Deprecation` and `Sunset` headers. Recorded in decisions.md.
- **Caching:** anonymous responses get `Cache-Control: public, max-age=60` and `Vary: Cookie, Authorization`. Authenticated responses get `Cache-Control: private, no-store`.
- **Request IDs:** every response carries `X-Request-Id`, which is generated if absent and forwarded to Drupal.
- **Body HTML** is sanitised on the server (allowlist) before it is returned.
- Drupal JSON:API 403 on a detail is mapped to 401 (anonymous, restricted) or 404 (draft) as in the S05 matrix. Drupal down maps to 503 `upstream_unavailable`.
- Every handler logs one JSON line per request: `ts, level, requestId, method, route, status, durationMs, user` (role only, never the token).

## Acceptance criteria
- **AC-S07-01** `GET /knowledge` as anonymous returns only public published items, with `meta.total` equal to 36 (seed) and `pageSize` 10.
- **AC-S07-02** `q=genome` returns the counts from S05. `q=zebrafish` returns 200, `data: []`, `meta.total: 0`.
- **AC-S07-03** `category=<Research uuid>` returns only Research items. An unknown uuid returns 422 `validation_failed`.
- **AC-S07-04** Pagination: `page=2&pageSize=5` returns items 6–10 of the default sort. `links.next` and `links.prev` are correct. `page=999` returns an empty list.
- **AC-S07-05** `pageSize=51`, `page=0`, `q=a` and `foo=bar` each return 400 with the error shape and field details.
- **AC-S07-06** `status=any` returns 403 for anonymous and reader, and all items for editor.
- **AC-S07-07** Detail returns the KnowledgeDetail shape. Status codes follow the S05 matrix.
- **AC-S07-08** Every response (success and error) validates against `docs/openapi.yaml` (contract suite).
- **AC-S07-09** With `cms` stopped, `/knowledge` returns 503 `upstream_unavailable` within 5 seconds, and `/api/health` still returns 200 (liveness is independent of upstreams).
- **AC-S07-10** Anonymous responses carry `Cache-Control: public…`. Authenticated ones carry `private, no-store`.
- **AC-S07-11** `X-Request-Id` is echoed when it is sent, and generated when it is not.
- **AC-S07-12** A `<script>` in the body field never reaches the API output.
- **AC-S07-13** Sorting by each allowed value orders the results correctly.

## Tasks
- [x] `lib/api/drupal.ts`: a typed JSON:API client with a timeout, request ID forwarding and token passthrough.
- [x] `lib/api/mappers.ts`: JSON:API → API v1 shapes (unit-tested against recorded fixtures in `frontend/lib/api/__fixtures__/`).
- [x] `lib/api/schemas.ts`: zod schemas for query params, shared with the frontend.
- [x] `lib/api/errors.ts`: one error builder plus the Drupal → API error mapping.
- [x] Route handlers.
- [x] OpenAPI read paths, coordinated with the integrator.
- [x] Tests: unit tests for the mappers, schemas and errors. Integration and contract tests for AC-S07-01..13 (`tests/integration/api-read.test.ts`, `tests/contract/api-read.contract.test.ts`; the cases that need the real CMS are `it.fails` until the CMS lane merges).
