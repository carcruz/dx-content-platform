# S16: Frontend: category overview on the home page

**Lane:** Frontend · **Wave:** 3 · **Depends on:** S07, S09 · **Requirements:** R-FE-01, R-FE-15, R-FE-16 · **Decision:** [D40](../decisions.md#d40) · **Replaces:** [S14](S14-frontend-overview.md)

## Goal
Answer a first-time visitor's three questions before they search: what kinds of content are
here, how much, and how recent. S14 drew one band per item; with 36 to 72 items over 19
months that became noise. This overview has one row per category, so its size does not
depend on how many items there are.

## Owns
`frontend/lib/overview.ts`, `frontend/components/CategoryOverview*.tsx`, the `kh-overview`
styles in `frontend/styles/app.css`, and the overview section of `frontend/app/(public)/page.tsx`.

## Behaviour
- Shown on the home page above the cards, only on the unfiltered first page (no `q`, no
  `category`, page 1). Once someone searches or filters, the results come first.
- Every number comes from `listKnowledge` with the current user's auth, published only:
  - The total is `meta.total` of the unfiltered listing.
  - Each category's count and newest item come from one request filtered by that
    category (`pageSize=1`, newest first): `meta.total` and the first item.
  - For a signed-in user, each category's signed-in-only count comes from the same query
    with `accessLevel=restricted`. For a visitor this request is not made: the API would
    return nothing, and the page never shows a count the API did not return.
  - The monthly activity comes from the newest items, read 50 at a time until the 12-month
    window is covered, at most 10 pages (500 items). Past that the summary says the monthly
    figures cover the newest 500.
- The section is one HTML table, one row per category in the API's order, empty or not:
  - **Category:** a link to that category's listing (`?category=`).
  - **Items:** the count as a number and as a bar on a scale shared by all rows. For a
    reader, the signed-in-only part of the bar is hatched and the cell also says
    "N signed-in only".
  - **Last 12 months:** twelve small bars, one per month up to the current month (UTC),
    with "N in 12 months" as text. The bars are hidden from assistive technology; the same
    cell carries a visually hidden sentence naming each month that had items.
  - **Newest:** the newest item's title, as a link, and its publish date. "Nothing yet" for
    an empty category.
- A summary sentence above the table gives the total, the number of categories, the newest
  publish date and how many items appeared in the last 30 days. For a reader it says how
  many of the items are for signed-in users only.
- No client script, no tooltip, no hover state that carries information.
- On phone width the "Last 12 months" column is left out; the summary keeps the 30-day
  figure.
- On load the count bars grow from the left once. With *reduce motion* on, nothing moves.

## Acceptance criteria
- **AC-S16-01** As anonymous, the overview's total equals the listing's result count, each
  category's count equals that category's count from the API, and no signed-in-only or draft
  title, and no mention of signed-in-only content, appears in the overview.
- **AC-S16-02** As a reader, the total includes signed-in-only items, the summary says how
  many there are, and each category with such items shows a hatched segment and the text
  "N signed-in only" matching the API's count.
- **AC-S16-03** Each category link opens that category's listing with the same count, and
  each newest link opens the newest item in that category.
- **AC-S16-04** The overview is a table with column and row headers. The monthly bars are
  hidden from assistive technology and the same cell names, in text, every month that had
  items.
- **AC-S16-05** The overview is not shown when a search, a category filter or a page other
  than the first is active.
- **AC-S16-06** Keyboard and motion: the overview has at most two tab stops per category (its
  link and its newest item), and with reduced motion nothing in it animates. axe finds no
  serious or critical violation on the home page as visitor and reader, at desktop and phone
  width.
- **AC-S16-07** The overview model (unit tests): takes counts from `meta.total`, asks for
  signed-in-only counts only for a signed-in user, buckets items into the 12 months up to
  the current month and keeps empty months and empty categories, counts the last 30 days,
  stops paging once the window is covered, and flags a capped read.
- **AC-S16-08** The overview's size does not grow with the content: with 24 or 300 items it
  renders the same number of rows and month bars.

## Tasks
- [x] Spec, and S14 marked as replaced.
- [x] Overview model with unit tests (AC-S16-07, AC-S16-08).
- [x] Category overview component and styles, wired into the home page; gel component and
      caption removed.
- [x] E2E for AC-S16-01..06, and home-page rows in `tests/a11y/pages.ts`.
- [x] D40, design guide, screenshots.
