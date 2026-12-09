# S03: Knowledge Content model and workflow

**Lane:** CMS · **Wave:** 1 · **Depends on:** S02 · **Requirements:** R-CMS-01, R-CMS-02, R-CMS-03

## Goal
The content type, taxonomies and editorial workflow, defined entirely as exported config in `cms/config/sync`.

## Owns
`cms/config/sync/` (content model, workflow, JSON:API settings, file system settings)

## Content type `knowledge_content`

| Brief field | Machine name | Drupal type | Required | Notes |
|---|---|---|---|---|
| Title | `title` | core title | yes | max 255 |
| Summary | `field_summary` | text_long (plain) | yes | max 1000 characters, checked by a constraint |
| Body | `body` | text_with_summary, format `basic_html` | yes | |
| Featured image | `field_featured_image` | image, `public://knowledge/images` | no | jpg/png/webp, max 5 MB, alt text required |
| Category | `field_category` | entity_reference → taxonomy `category` | yes | single value |
| Tags | `field_tags` | entity_reference → taxonomy `tags` | no | multiple; created automatically from the editor UI |
| Author / content owner | `field_content_owner` | string | yes | team or person (D13). Node `uid` kept for audit |
| Published date | `field_published_date` | datetime (date only) | yes | editorial date, defaults to today |
| Last updated | `changed` | core changed | auto | |
| Supporting document | `field_supporting_document` | file, `private://knowledge/docs` | no | pdf only, max 10 MB (D14) |
| Access level | `field_access_level` | list_string `public` / `restricted` | yes | default `public` |
| Publication status | `moderation_state` | content moderation | yes | `draft` / `published` |

Taxonomy `category` terms (seeded): Research, News, Events, Policy, Guidance, Reports.
Taxonomy `tags`: free tagging.

Workflow `editorial_knowledge`: states `draft` and `published`; transitions `create_new_draft`, `publish`, `unpublish` (published → draft). Applies only to `knowledge_content`.

## Acceptance criteria
- **AC-S03-01** The field storage and field instances exist with the types and required flags in the table (checked via `drush field:info` or the JSON:API schema).
- **AC-S03-02** Creating a node without any required field fails validation. One case per required field, tested through the write API (S08).
- **AC-S03-03** A new node defaults to `draft`, and `field_access_level` defaults to `public`.
- **AC-S03-04** The `publish` transition sets the node to published, and `unpublish` returns it to draft.
- **AC-S03-05** `field_supporting_document` stores files under `private://`. A direct `/system/files/...` request by anonymous for a restricted item's PDF returns 403.
- **AC-S03-06** `changed` updates on every save.
- **AC-S03-07** *(Superseded by D22.)* A published item with a newer draft revision still serves the published revision to anonymous users and readers.
- **AC-S03-08** JSON:API exposes `node--knowledge_content`, `taxonomy_term--category` and `taxonomy_term--tags`. Other resource types not needed by consumers (users' emails, config) are disabled or restricted.

## Tasks
- [x] Build the model in a throwaway install, then `drush cex` into `cms/config/sync`.
- [x] Set the private file path in config and settings.
- [x] Trim the JSON:API resources (core settings; `jsonapi_extras` only if justified in decisions.md).
- [ ] Tests: integration tests for AC-S03-01, 03, 04, 05, 06, 07 and 08. AC-S03-02 lives in the S08 suite. (Done except AC-S03-07: not reachable with the two-state workflow, see the CMS lane report.)
