# S14: Frontend: overview of published content (gel lanes)

> **Replaced by [S16](S16-frontend-category-overview.md) ([D40](../decisions.md#d40)).** With the
> larger seed (D39) one band per item became too dense to read. Kept as a record; its
> acceptance criteria are no longer tested.

**Lane:** Frontend · **Wave:** 3 · **Depends on:** S07, S09 · **Requirements:** R-FE-01, R-FE-15, R-FE-16 · **Decision:** [D37](../decisions.md#d37)

## Goal
Give visitors, before they search, a picture of everything they can read: what kinds of
content exist and when each item was published. The picture comes from the subject matter:
each category is a lane of a gel, each item a band at its publish month, with a month
ladder beside it.

## Owns
`frontend/lib/overview.ts`, `frontend/components/GelOverview*.tsx`, the `kh-gel` styles in
`frontend/styles/app.css`, and the overview section of `frontend/app/(public)/page.tsx`.

## Behaviour
- Shown on the home page above the cards, only on the unfiltered first page (no `q`, no
  `category`, page 1). Once someone searches or filters, the results come first.
- Built from `listKnowledge` with the current user's auth (published only, newest first),
  the same in-process API the listing uses. Nothing is counted or drawn that the API did not
  return to this user. It reads up to four pages of 50 (200 items); past that the summary
  says it shows the newest 200.
- One lane per category, in the category order of the API. One row per month from the
  oldest to the newest item (newest at the top); spans over 24 months group by quarter.
- Each band is a link to its item. Its accessible name gives the title, the category, the
  publish month and, for readers, "signed-in only". Signed-in-only bands are hatched, so the
  difference does not rely on colour.
- Each lane heading links to that category's listing (`?category=`) and shows its count.
- A caption names the band under the pointer or with keyboard focus.
- *Show as a table* lists the same items (month, title, category) as links.
- A skip link before the chart moves past it to the results.
- On load the bands run down from the top of their lane into place once. With *reduce motion* on,
  nothing moves.

## Acceptance criteria
- AC-S14-01 As anonymous, the overview draws one band per public, published item: the
  band count equals the listing's result count, and no signed-in-only or draft title appears
  in it, not even in the table.
- AC-S14-02 As a reader, signed-in-only items appear as hatched bands whose accessible
  name says "signed-in only", and the summary says how many there are.
- AC-S14-03 Each lane heading links to that category's listing with the right count, and
  each band opens its item.
- AC-S14-04 The table equivalent lists the same items as the chart, with links.
- AC-S14-05 The overview is not shown when a search, a category filter or a page other
  than the first is active.
- AC-S14-06 Keyboard: focusing a band shows its title in the caption, and the skip link
  moves focus past the chart. axe finds no serious or critical violation on the home page as
  visitor and reader, at desktop and phone width, and nothing animates with reduced motion.
- AC-S14-07 The overview model groups items by month (or quarter beyond 24 months),
  keeps empty months and empty lanes, and counts signed-in-only items (unit tests).

## Tasks
- [x] Overview model with unit tests (AC-S14-07).
- [x] Gel-lane component, caption, table and styles; wired into the home page.
- [x] E2E for AC-S14-01..06, and home-page rows in `tests/a11y/pages.ts`.
- [x] Design guide, D37 and refreshed accessibility report.
