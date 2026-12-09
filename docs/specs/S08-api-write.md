# S08: API v1: create, update, upload

**Lane:** API · **Wave:** 2 · **Depends on:** S06, S07 · **Requirements:** R-API-06, R-API-07, R-API-09, R-API-10, R-CMS-03, R-FE-10, R-FE-11, R-FE-13, R-FE-14, R-AUTH-03

## Goal
Editors create and update Knowledge Content through `/api/v1`, with validation in the BFF **and** in Drupal. Drupal still enforces permissions; the BFF never writes with elevated credentials.

## Owns
`frontend/app/api/v1/knowledge/` (POST/PATCH handlers), `frontend/app/api/v1/uploads/`, `frontend/lib/api/write-schemas.ts`

## Endpoints

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| POST | `/api/v1/uploads/images` | editor | `multipart/form-data` field `file` | 201 `{id, url, width, height}` |
| POST | `/api/v1/uploads/documents` (S) | editor | `multipart/form-data` field `file` (PDF) | 201 `{id, filename, sizeBytes}` |
| POST | `/api/v1/knowledge` | editor | `KnowledgeInput` JSON | 201 `{data: KnowledgeDetail}` plus a `Location` header |
| PATCH | `/api/v1/knowledge/{id}` | editor | partial `KnowledgeInput` | 200 `{data: KnowledgeDetail}` |

```json
// KnowledgeInput
{
  "title": "string 1–255",
  "summary": "string 1–1000",
  "body": "HTML string, required, sanitised server side",
  "categoryId": "uuid (existing)",
  "tagNames": ["string 1–50", "... max 10"],
  "contentOwner": "string 1–255",
  "publishedAt": "YYYY-MM-DD",
  "accessLevel": "public | restricted",
  "status": "draft | published",
  "featuredImage": { "id": "uuid from upload", "alt": "string 1–255" } | null,
  "supportingDocumentId": "uuid from upload | null"
}
```

The same zod schema is used by the frontend form (S10) and by these handlers. Drupal validation errors (constraint violations) are mapped to 422 with `details: [{field, message}]`.

Uploads: images must be jpg, png or webp, at most 5 MB, checked by magic bytes and not only by extension. Documents must be PDF, at most 10 MB. A file that is too big gives 413. The wrong type gives 415.

## Acceptance criteria
- **AC-S08-01** An editor POST with a valid body returns 201, a `Location` of `/api/v1/knowledge/{id}`, and a body that validates against the contract. The item appears in the anonymous listing when it is `published` and `public`.
- **AC-S08-02** Anonymous POST or PATCH returns 401. Reader POST or PATCH returns 403. Proven both via `/api/v1` and via JSON:API directly with the reader's token (Drupal refuses on its own).
- **AC-S08-03** Each missing required field gives 422 `validation_failed` with that field in `details`. One test per field (this also proves AC-S03-02).
- **AC-S08-04** Malformed JSON gives 400. The wrong content type gives 415.
- **AC-S08-05** An unknown `categoryId` or `featuredImage.id` gives 422.
- **AC-S08-06** A PATCH that changes `status` from published to draft hides the item from anonymous users (works with AC-S05-06).
- **AC-S08-07** A PATCH on a non-existent id gives 404.
- **AC-S08-08** Image upload: a valid PNG gives 201. A 6 MB file gives 413. A `.png` that is really a text file gives 415.
- **AC-S08-09** A `featuredImage` without `alt` gives 422.
- **AC-S08-10** A `<script>` in `body` is stripped before it is stored or returned.
- **AC-S08-11** `tagNames` that don't exist are created. Existing ones are reused, matched case-insensitively.
- **AC-S08-12** A cookie-authenticated write with a foreign `Origin` gives 403 (with AC-S06-05).

## Tasks
- [ ] Write schemas shared with S10.
- [ ] Upload handlers that stream to Drupal's JSON:API file upload endpoint with the user's token.
- [ ] Create and update handlers: map the input to a JSON:API document and resolve tags.
- [ ] Map Drupal 422 responses to API `details`.
- [ ] OpenAPI write paths, coordinated with the integrator.
- [ ] Tests: unit tests for the schemas. Integration and contract tests for AC-S08-01..12. All test items titled `[test] …`.
