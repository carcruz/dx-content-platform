# Access control

**Rule:** access is decided in Drupal, on the server, for every channel. The frontend only
reflects the decision. It never makes one.

The BFF may refuse a request early, for example a reader asking for `status=draft` (403) or
a write without a matching `Origin`, but it never grants access that Drupal would refuse:
every read and write goes to Drupal with the caller's own token.

## The rules

| Item | Who can see it |
|---|---|
| Public, published | everyone |
| Restricted, published | signed-in readers and editors |
| Draft (any access level) | editors only |

## How Drupal enforces them: node grants

[`knowledge_access`](../../cms/web/modules/custom/knowledge_access/src/Hook/KnowledgeAccessHooks.php)
gives every Knowledge Content node **exactly one** view grant, in one of three *realms*:

```mermaid
flowchart LR
  node[Knowledge Content node] --> pub{published?}
  pub -->|no| r3[realm knowledge_unpublished]
  pub -->|yes| lvl{access level}
  lvl -->|public| r1[realm knowledge_public]
  lvl -->|restricted or missing| r2[realm knowledge_restricted]
```

Each user then *holds* realms based on their permissions:

| Realm | Held by |
|---|---|
| `knowledge_public` | everyone, including anonymous |
| `knowledge_restricted` | users with `view restricted knowledge content` (readers, editors) |
| `knowledge_unpublished` | users with `view any unpublished content` (editors) |

**Why grants, and not a check in the API layer?** Drupal applies grants everywhere it reads
nodes: single entity access, entity queries and JSON:API collections (through the
`node_access` query tag), views, and private file downloads. A rule in the BFF would protect
only the BFF ([D3](../decisions.md#d3--restricted-content-enforced-with-drupal-node-access-grants-accepted)).

**Fails closed:** any access level other than an explicit `public` (missing, unexpected) is
treated as restricted.

**Why a third realm for drafts?** Without it, an unpublished node has no grant row at all, and
the `node_access` query returns nothing, so even editors would see no drafts in listings
([D23](../decisions.md#d23--editors-see-drafts-through-a-third-grant-realm-accepted)).

## 401 or 404?

A hidden item gets a different status code depending on *why* it is hidden
([D15](../decisions.md#d15--status-codes-for-hidden-content-accepted)):

| Case | `/api/v1` | Reason |
|---|---|---|
| Restricted item, anonymous caller | **401** | Its existence is not secret, and signing in may grant access |
| Draft, non-editor | **404** | Its existence stays hidden |

Drupal answers 403 in both cases. To tell them apart without a second request,
`knowledge_access` denies restricted items with an explicit reason ("restricted"). The BFF
maps an anonymous 403 with that reason to 401. **Every other 403 becomes 404**, so if the
reason ever goes missing, the result is still hidden content (fails closed).

## The full matrix

**Detail** (`GET /api/v1/knowledge/{id}`):

| | Public published | Restricted published | Public draft | Restricted draft |
|---|---|---|---|---|
| Anonymous | 200 | 401 | 404 | 404 |
| Reader | 200 | 200 | 404 | 404 |
| Editor | 200 | 200 | 200 | 200 |

**Collections:** anonymous get the 12 public items, readers get 18, and editors get all 24
with `status=any`. Search never returns an item the caller couldn't open directly: `genome`
gives 3 results anonymously and 4 as a reader.

**Files:** supporting PDFs live on Drupal's private file system. `/api/v1/files/{id}` streams
one only if Drupal lets the caller see the item (anonymous: 401, reader: 200). Featured images
are public files, so a restricted item's image is reachable if someone knows its URL. That is
a documented trade-off ([D14](../decisions.md#d14--private-supporting-documents-public-images-accepted)).

Full matrix, with the JSON:API channel: [S05](../specs/S05-access-control.md#access-matrix).

## How it's proven

- **Access matrix suite** ([`tests/integration/access-matrix.ts`](../../tests/integration/access-matrix.ts)):
  every cell above is a data row, run against the live stack **twice**: through `/api/v1`, and
  directly against Drupal JSON:API with a bearer token. The second channel proves the rules
  hold without the BFF.
- **Membership, not counts:** collection tests check which UUIDs come back, so swapping one
  item for another can't pass by accident.
- **Kernel test:** the grant written for every combination of access level and status.
- **Changes are immediate:** switching restricted to public, or publishing to draft, takes
  effect on the next request with no cache clear (AC-S05-05, AC-S05-06). The one exception is
  a shared cache: anonymous API answers allow `max-age=60`, so a proxy or CDN may keep serving
  a just-unpublished public item for up to a minute. Signed-in answers are never cached.
- **At runtime:** the `api_restricted_guard` probe requests a restricted item anonymously every
  15 seconds and expects 401. `AccessGuardBroken` fires on any other answer.

## Extending it

Per-group access (for example, restricted to one team) is another realm with group ids as
grant ids. The API contract doesn't change
([D11](../decisions.md#d11--one-restricted-access-level-accepted)).
