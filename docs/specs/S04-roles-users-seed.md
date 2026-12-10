# S04: Roles, users and seed data

**Lane:** CMS · **Wave:** 1 (the fixture file is written in Wave 0) · **Depends on:** S03 · **Requirements:** R-CMS-04, R-CMS-09, R-AUTH-01, R-AUTH-02

## Goal
Roles and permissions as config, three test users from env, and a deterministic seed that every test can rely on.

## Owns
`cms/config/sync/user.role.*`, `cms/scripts/seed/` (fixture JSON, images, PDFs, seed script)

## Roles

| Role | Machine name | Key permissions |
|---|---|---|
| Anonymous | `anonymous` | `access content` |
| Reader | `reader` | `access content`, `view restricted knowledge content` (defined by S05) |
| Editor | `editor` | reader permissions, plus `create/edit any knowledge_content content`, `view any unpublished content`, `use editorial_knowledge transition *`, `create terms in tags`, `access files overview` is **not** granted |
| Administrator | `administrator` | everything. Uses the CMS UI at `:8080/user/login` only (R-AUTH-02) |

Editors get no admin UI permissions (no config, no user management).

## Users
`admin` (administrator), `editor` (editor), `reader` (reader). Passwords come from `.env`. Emails are `<name>@example.com`.

## Seed fixture: `cms/scripts/seed/content.json`
72 items with **fixed UUIDs**: 6 categories × 12 items. Items 1–4 of each category are the
original set; items 5–12 were added later so the listing and the home page overview look like
a working site, with recent dates. Each category has:

| Items | Access | State |
|---|---|---|
| 1, 2, 5–8 | public | published |
| 3, 9, 10 | restricted | published |
| 4 | public in Research/News/Events, restricted in Policy/Guidance/Reports | draft |
| 11 | public | draft |
| 12 | restricted | draft |

Totals: **36 public published, 18 restricted published, 9 public drafts, 9 restricted drafts.**
Expected visibility: anonymous 36, reader 54, editor 72 (with `status=any`).

Search fixtures, so keyword tests are deterministic:
- The keyword **"genome"** appears in the title or summary of exactly 3 public published, 1 restricted published and 1 draft item.
- The keyword **"zebrafish"** appears in no item (for the empty-result tests).
- Items 5–12 use neither word, so the counts above hold.

Other rules:
- At least 8 items have a featured image (small committed JPEG/PNG files, under 100 KB each, with alt text).
- At least 4 items have a PDF; at least 2 of those are restricted.
- At least 3 different `field_content_owner` values.
- `field_published_date` values spread across 2025–2026, so sorting tests are meaningful.

Seed script: `drush php:script seed.php` reads the JSON, creates the terms and nodes with the given UUIDs, and is idempotent (skips UUIDs that already exist).

## Acceptance criteria
- **AC-S04-01** After install, exactly the users `admin`, `editor` and `reader` exist with their roles, and can log in with the `.env` passwords.
- **AC-S04-02** After install, the 72 fixture items exist with the UUIDs, states and access levels from the fixture.
- **AC-S04-03** Running the seed a second time creates no duplicates.
- **AC-S04-04** The editor cannot open `/admin/config`, `/admin/people` or `/admin/structure` (403).
- **AC-S04-05** The reader cannot open `/node/add/knowledge_content` (403).
- **AC-S04-06** Every category has at least one public published item.

## Tasks
- [x] Write `content.json` with realistic, original life-science flavoured copy (Wave 0 delivers this file early for the other lanes).
- [x] Image and PDF fixtures.
- [x] Role config with exactly the permissions above.
- [x] Seed script, called from `init.sh` on first install.
- [x] Tests: AC-S04-01..06 in `tests/integration/seed.test.ts` and `roles.test.ts`. (Delivered as `tests/integration/cms-seed-roles.test.ts`.)
