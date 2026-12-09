# The API: `/api/v1`

`/api/v1` is the public contract for every consumer: the frontend and any other site or app.
It is implemented as Next.js route handlers (a backend-for-frontend, BFF), and Drupal JSON:API
is not part of the public contract. Locally the CMS port publishes JSON:API so the access
tests can prove the rules hold without the BFF; in production only the BFF would reach it ([D2](../decisions.md#d2--nextjs-as-frontend-and-backend-for-frontend-accepted)).

**Contract:** [`docs/openapi.yaml`](../openapi.yaml) (OpenAPI 3.1). The running stack also
serves it at `/api/v1/openapi.json`, renders it as a reference page at `/api-docs` (D31), and
contract tests check every response against it.

## Why not expose JSON:API directly?

| Concern | JSON:API directly | `/api/v1` |
|---|---|---|
| Shape | Drupal's (`field_*`, `relationships`, `included`) | Plain, purpose-built (`category.name`, `featuredImage.url`) |
| Stability | Changes with the content model | Versioned. Additive changes only within v1 |
| Errors | JSON:API error objects; a restricted item is 403 | One shape; restricted is 401 for anonymous callers, drafts 404 |
| Tokens | The browser would need one in script-readable storage | Encrypted in an `HttpOnly` cookie; bearer tokens for other apps |
| Search and pagination | Raw filters, no total count | `q`, `category`, `page`, `meta.total` |

The cost is one more layer to maintain. Other channels can still use JSON:API with their own
OAuth client if they really need to.

## Endpoints

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/knowledge` | anyone | List, search (`q`), filter (`category`, `tag`, `accessLevel`), sort, paginate. Editors can add `status=draft\|any` |
| GET | `/knowledge/{id}` | anyone | Detail |
| POST | `/knowledge` | editor | Create |
| PATCH | `/knowledge/{id}` | editor | Partial update |
| POST | `/uploads/images`, `/uploads/documents` | editor | Upload a featured image or a PDF |
| GET | `/files/{id}` | depends on the item | Download a supporting PDF |
| GET | `/categories`, `/tags` | anyone | Taxonomy terms |
| POST/GET | `/auth/login`, `/auth/logout`, `/auth/me` | browsers | Cookie session |

Copy-paste `curl` examples: [README → API](../../README.md#api).

## One error shape

Every error, from every route, looks like this
([`frontend/lib/api/errors.ts`](../../frontend/lib/api/errors.ts)):

```json
{ "error": { "status": 422, "code": "validation_failed", "message": "…",
             "details": [{ "field": "categoryId", "message": "Unknown category" }] } }
```

| Status | When |
|---|---|
| 400 | malformed query or body, unknown parameter |
| 401 | not signed in, bad credentials, or a restricted item requested anonymously |
| 403 | signed in but not allowed; foreign `Origin` on a cookie write; admin sign-in |
| 404 | doesn't exist, **or is a draft you may not see** |
| 413 / 415 | upload too large / wrong type (checked by magic bytes, not by extension) |
| 422 | validation failed, with per-field `details` (from zod or from Drupal) |
| 503 | the CMS is unreachable |

## Reading

- **Search** runs in Drupal as JSON:API filters: case-insensitive `CONTAINS` on title and
  summary, plus category and tag filters. There is no separate search service at this scale.
  Search API with Solr or OpenSearch is the next step, behind the same contract
  ([D7](../decisions.md#d7--server-side-search-with-jsonapi-filters-accepted)).
- **Total count:** core JSON:API doesn't return one. The BFF works it out from the last page,
  or by walking ids only ([D19](../decisions.md#d19--api-v1-read-side-how-the-bff-talks-to-drupal-accepted)).
- **Caching:** anonymous successes are `public, max-age=60`. Anything authenticated, and every
  error, is `no-store`. `Vary: Cookie, Authorization` throughout.
- **Body HTML** is sanitised with an allowlist on every read, from the stored source.

## Writing

Validate in the BFF, decide in Drupal ([D28](../decisions.md#d28--api-v1-write-side-validate-in-the-bff-decide-in-drupal-accepted)):

1. Resolve the caller and check the editor role. This is only to fail fast: Drupal checks again.
2. Validate with **one zod schema** ([`write-schemas.ts`](../../frontend/lib/api/write-schemas.ts)),
   shared with the browser form, so the client and the server can't disagree.
3. Check referenced ids up front, so an unknown category is a 422 on the right field rather
   than a JSON:API 404. Look up tags and create any that are missing.
4. Sanitise the body.
5. Write through JSON:API with the caller's token. Drupal's entity, field and moderation
   access decide, and its 422 violations are mapped back to the same field names.

**Uploads** are buffered with size limits (images 5 MB, PDFs 10 MB, refused early from
`Content-Length`) and typed by magic bytes. They go to Drupal's file-field upload endpoints.
Image dimensions are read from the file headers, so no image library is needed.

## Versioning

The major version is in the path. Additive changes (new fields, new optional parameters) stay
in v1. A breaking change ships as `/api/v2`, with `Deprecation` and `Sunset` headers on v1.

## Where it's tested

Unit tests for mappers, schemas, sanitising and errors (`frontend/lib/api/*.test.ts`).
Contract tests check every response against `openapi.yaml` (`tests/contract/`). Integration
tests run reads and writes against the live stack (`tests/integration/api-*.test.ts`). Specs:
[S07](../specs/S07-api-read.md), [S08](../specs/S08-api-write.md).
