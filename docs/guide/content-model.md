# Content model and CMS

Drupal 11 runs headless. Everything about it (content type, fields, workflow, roles,
permissions, OAuth, JSON:API settings) is **exported configuration** in `cms/config/sync`, so
every install is identical and changes go through review like code.

## Knowledge Content

| Field | Machine name | Type | Required | Notes |
|---|---|---|---|---|
| Title | `title` | core title | yes | |
| Summary | `field_summary` | long plain text | yes | max 1,000 characters |
| Body | `body` | rich text (`basic_html`) | yes | sanitised again by the API on every read |
| Featured image | `field_featured_image` | image, `public://` | no | JPEG/PNG/WebP, 5 MB, alt text required |
| Category | `field_category` | term reference | yes | Research, News, Events, Policy, Guidance, Reports |
| Tags | `field_tags` | term references | no | free tagging, created on save |
| Content owner | `field_content_owner` | text | yes | a team or a person ([D13](../decisions.md#d13--content-owner-as-a-text-field-accepted)); the node author is still kept for audit |
| Published date | `field_published_date` | date | yes | editorial date |
| Last updated | `changed` | automatic | | |
| Supporting document | `field_supporting_document` | file, **`private://`** | no | PDF, 10 MB ([D14](../decisions.md#d14--private-supporting-documents-public-images-accepted)) |
| Access level | `field_access_level` | `public` / `restricted` | yes | default `public` |
| Publication status | `moderation_state` | workflow | yes | `draft` / `published` |

The full definition, with acceptance criteria: [S03](../specs/S03-content-model.md).

## Workflow

A core Content Moderation workflow with two states:

```mermaid
stateDiagram-v2
  [*] --> Draft: create
  Draft --> Published: publish
  Published --> Draft: unpublish
  Draft --> Draft: save
  Published --> Published: save
```

Draft is a *default-revision* state, so unpublishing hides an item **immediately**. The
trade-off: an editor can't stage a draft behind a live version. A third state restores that
later without changing the API ([D22](../decisions.md#d22--two-state-workflow-draft-is-a-default-revision-state-accepted)).

## Roles

| Role | Key permissions |
|---|---|
| Anonymous | `access content` |
| Reader | plus `view restricted knowledge content` |
| Editor | plus create and edit any Knowledge Content, the publish transitions, `view any unpublished content`, create tags |
| Administrator | everything, in the CMS only |

## Custom modules

| Module | Why it exists |
|---|---|
| `knowledge_access` | Node grants from Access level and publication state. See [Access control](access-control.md) |
| `knowledge_hub` | Disables every JSON:API resource except the five the platform needs ([D25](../decisions.md#d25--writable-but-trimmed-jsonapi-accepted)). Applies an OAuth client's default scopes when a token request names none ([D24](../decisions.md#d24--password-grant-via-simple_oauth_password_grant-with-consumer-default-scopes-accepted)) |
| `platform_health` | `/health` as JSON. A small file included from `settings.php` answers 503 before Drupal boots if the database is unreachable ([D26](../decisions.md#d26--health-check-that-answers-before-drupal-boots-accepted)) |

## Install, upgrade and seed

[`cms/docker/init.sh`](../../cms/docker/init.sh) is the container entrypoint:

1. Wait for MariaDB.
2. **Empty database:** `drush site:install --existing-config`, then users and OAuth clients
   from `.env`, then the seed content, then an "install complete" marker.
3. **Existing site:** `drush deploy` (updates, config import, cache rebuild), then users and
   OAuth clients again, so a password changed in `.env` takes effect on restart.
4. Rebuild node access if Drupal flagged it as stale.
5. Start Apache (port 8080, user `www-data`).

**Seed data:** 24 items with fixed UUIDs in
[`cms/scripts/seed/content.json`](../../cms/scripts/seed/content.json): 4 per category, 12
public published, 6 restricted published, 6 drafts, with generated images and PDFs. The tests
import the same file, so it is the single source of truth for expected results.

**Changing configuration:** make the change in the admin UI, then
`docker compose exec cms drush config:export -y`, copy the files into `cms/config/sync` and
commit them.

## The image

One `php:8.3-apache` based image ([D10](../decisions.md#d10--drupal-served-by-a-single-phpapache-image-accepted)).
It is built in stages: Composer runs in a build stage that matches the runtime's PHP
extensions, the runtime stage has no compilers, and a separate `dev` target carries phpcs and
PHPUnit. Apache logs to stdout and includes each request's `X-Request-Id`.
