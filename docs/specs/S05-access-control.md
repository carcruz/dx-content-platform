# S05: Server-side access control (`knowledge_access`)

**Lane:** CMS · **Wave:** 1 · **Depends on:** S04 · **Requirements:** R-CMS-07, R-CMS-08, R-AUTH-01, R-AUTH-03, R-FE-14

## Goal
Restricted and unpublished content is protected inside Drupal, so every channel (JSON:API, views, entity queries, files, the BFF) gets the same answer. The frontend never decides access.

## Owns
`cms/web/modules/custom/knowledge_access/`

## Design
- Permission: `view restricted knowledge content`.
- `hook_node_access_records()`: for **published** `knowledge_content` only, write the grant `knowledge_public` (gid 1) or `knowledge_restricted` (gid 1), depending on `field_access_level`. Unpublished nodes get no view grant, so only users with `view any unpublished content` or bypass can see them.
- `hook_node_grants()`: every user gets `knowledge_public`. Users with the permission also get `knowledge_restricted`.
- Install hook: `node_access_rebuild()`.
- Private files follow node access through core file field access, so a restricted item's PDF is protected too.

## Access matrix

Items (seeded, from S04): **PP** = public published, **RP** = restricted published, **PD** = public draft, **RD** = restricted draft.

### Detail: `GET /api/v1/knowledge/{id}` (channel `api-v1`)
| Subject | PP | RP | PD | RD |
|---|---|---|---|---|
| anonymous | 200 | 401 | 404 | 404 |
| reader | 200 | 200 | 404 | 404 |
| editor | 200 | 200 | 200 | 200 |

### Detail: `GET /jsonapi/node/knowledge_content/{uuid}` (channel `jsonapi`, Drupal directly, bearer token)
| Subject | PP | RP | PD | RD |
|---|---|---|---|---|
| anonymous | 200 | 403 | 403 | 403 |
| reader | 200 | 200 | 403 | 403 |
| editor | 200 | 200 | 200 | 200 |

### Collection
| Subject | `api-v1` default | `api-v1` `status=any` | `jsonapi` collection |
|---|---|---|---|
| anonymous | 12 PP only | 403 | only PP |
| reader | 12 PP + 6 RP | 403 | PP + RP |
| editor | 12 PP + 6 RP | all 24 | all 24 |

### Search leakage
`GET /api/v1/knowledge?q=genome` returns 3 items for anonymous, 4 for reader, and never includes the draft.

### Files
| Subject | RP's PDF via `/system/files/...` | RP's PDF via `/api/v1/files/{id}` |
|---|---|---|
| anonymous | 403 | 401 |
| reader | 200 | 200 |

## Acceptance criteria
- **AC-S05-01** Every cell of the detail matrices holds, for both channels.
- **AC-S05-02** Every cell of the collection matrix holds, checked by UUID membership, not just counts.
- **AC-S05-03** Search never returns an item that the subject could not open directly.
- **AC-S05-04** File access follows the files matrix.
- **AC-S05-05** Changing an item from restricted to public (or the reverse) updates its grants immediately. The next request reflects the change with no cache clear.
- **AC-S05-06** Unpublishing a published item (publish → draft) hides it from anonymous users and readers immediately.
- **AC-S05-07** Kernel test: the grants written for every combination of access level and status match the design.
- **AC-S05-08** Module passes phpcs (Drupal and DrupalPractice standards).

## Tasks
- [x] Module: `.info.yml`, `.permissions.yml`, `.module` (two hooks plus an entity save hook if a grant refresh is needed), `.install`.
- [x] Kernel test (AC-S05-07).
- [x] `tests/integration/access-matrix.ts`: the data-driven table, written first by the QA lane with `it.fails`.
- [x] Record the 401 vs 404 vs 403 choices (D15) in decisions.md.
