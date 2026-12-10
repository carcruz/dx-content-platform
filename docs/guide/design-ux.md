# Design and user experience

The brief asks for "a modern accessible frontend", preferably on the EMBL-EBI Visual
Framework, and assesses "accessibility and user-centred design". This page covers who the
users are, what each of them can do, how every state of the interface is handled, and how
accessibility is built in and checked.

## Principles

1. **One clear task per page.** Find content, read it, sign in, or manage it.
2. **Say what happened and what to do next.** Every empty, error or blocked state explains
   itself and offers a way forward. None ends in a dead end.
3. **The page tells the truth.** The HTTP status matches what the user sees (404, 403, 503),
   and the interface never offers an action the server would refuse.
4. **Accessible by construction, then verified.** Semantic HTML and Visual Framework
   components first. Automated axe checks and a keyboard-only journey prove it.

## Users and journeys

| User | Goal | Journey |
|---|---|---|
| **Visitor** (anonymous) | Find and read public content | Home → the overview (a category name opens its listing, a newest title opens the item), or search, or one click on a category chip under the search box (a second click, or *All*, turns it off) → result count → detail → *More in {category}* or *Back to results* (the same search, filter and page) → PDF download |
| **Reader** (signed in) | Also read restricted content | Restricted item → "Sign in to view this content" → sign in → back to the item |
| **Editor** | Publish and maintain content | Sign in → *Manage content* (filter by status, search) → create or edit → *Save draft* or *Publish* → item with a confirmation saying who can read it, and links back to *Manage content*, *Edit again* or *Create another item* |
| **Administrator** | Configure the CMS | Works in Drupal's admin UI. The frontend refuses admin sign-ins and points to the CMS |

Each journey is a Playwright test (E2E-01 to E2E-08 in the
[testing strategy](../specs/testing-strategy.md#e2e-journeys-minimum-set)).

## Visual Framework

The frontend uses the [EMBL-EBI Visual Framework 2](https://stable.visual-framework.dev/)
through its pinned npm packages (`@visual-framework/vf-*`): global header, buttons, cards,
badges, form controls, pagination and typography. Local styles (`frontend/styles/app.css`,
prefixed `kh-`) handle layout and the few patterns VF doesn't have: the search panel, the
error summary, the notice banners. The design stays recognisably EMBL-EBI without forking the
framework.

## First-run tips

Each role gets a short welcome strip where its work starts
([D34](../decisions.md#d34)):

| Role | Where | Says |
|---|---|---|
| Visitor | Listing | Start with a search; staff and partners can sign in to read more |
| Reader | Listing, after sign-in | Items marked *Signed-in only* now appear in the listing and search |
| Editor | *Manage content* | How publishing works in three steps, with *Create a draft* |

The strip is part of the page, never a modal: it blocks nothing and holds no focus.
*Hide these tips* works without JavaScript and is remembered; with JavaScript, focus moves
to the page heading and a live region says the tips are hidden. *Show welcome tips again*
in the footer brings them back. The tips never name or count content the person can't see.
On the public demo only, the visitor strip adds one line saying the site is an assessment
demo, with links to this documentation and the code.

## Identity

Within the Visual Framework (IBM Plex Sans, VF greens and blues, VF components) the site
adds a wordmark (three stacked index tabs) and one drawing per category, used for the
sample images and for cards without an image
([D35](../decisions.md#d35)).
Labels are in sentence case.

## Overview of published content

Above the cards, the unfiltered home page shows what the person can read at a glance
([D40](../decisions.md#d40),
spec [S16](../specs/S16-frontend-category-overview.md)). It answers a first-time visitor's
questions before they know what to search for: what kinds of content are here, how much,
and how recent. A summary sentence gives the total, the newest date and how many items
appeared in the last 30 days. Under it, a table has one row per category: its count as a
number and a bar, its last 12 months as small bars, and its newest item. Its size does not
grow with the content, from 24 items to thousands. The count bars are the site's one moment
of motion: they grow from the left once, on load.

It replaces the gel-lane chart of [D37](../decisions.md#d37), which drew one band per item.
With the larger sample set (D39) that meant 36 to 72 bands across 19 months: every lane
showed the same count, recent items were scattered, and the bands added 42 tab stops before
the results.

| Part | How |
|---|---|
| Data | Each number is `meta.total` from the person's own `/api/v1` listing requests, published only: one unfiltered request, one per category, and, for signed-in users only, one per category for signed-in-only items. A visitor's numbers never include signed-in-only items or drafts. The monthly bars come from the newest items, read until the 12 months are covered (at most 500) |
| Signed-in only | For a reader, the signed-in-only part of each count bar is hatched, the cell says "3 signed-in only", and the summary gives the total. Hatching and words, not colour alone |
| Links | Each category name opens that category's listing. Each newest title opens the item |
| Text equivalent | The chart is drawn inside a real table, with column and row headers. The bars are hidden from screen readers; each cell says the same in text ("7 in 12 months", then every month that had items) |
| Keyboard | Two tab stops per category (12 for six categories, against 42 for the gel), no hover states that carry information, no client script |
| Motion | With *reduce motion* switched on, nothing moves |
| Phone | The monthly strip is left out; the summary keeps the 30-day figure |
| When | Only on the unfiltered first page. After a search or a filter, the results come first |

<div class="ux-gallery">
  <figure><img src="../screenshots/ux-overview.png" alt="The overview as a visitor sees it: a summary saying 36 items in 6 categories, the newest published on 9 December 2026, then a table with one row per category: Events to Research, six items each with a bar, twelve small monthly bars, and the newest title and date" loading="lazy" /><figcaption>The overview as a visitor sees it</figcaption></figure>
  <figure><img src="../screenshots/ux-overview-reader.png" alt="The overview as a reader sees it: 54 items, 18 of them for signed-in users only, nine per category, the last third of each count bar hatched and labelled 3 signed-in only" loading="lazy" /><figcaption>The same overview for a reader: signed-in-only items hatched and counted</figcaption></figure>
</div>

## Every state, designed

| State | What the user sees | Status |
|---|---|---|
| Overview | On the unfiltered first page: a summary of what this person can read and a table of its categories, with counts, the last 12 months and the newest item. Left out when there is nothing published | 200 |
| Results | A live result count ("3 results for "genome"") and cards with title, summary, image, category, owner and date | 200 |
| No results | "No content matches …", tips (spelling, what search looks at), *Clear search* and *Browse all content* | 200 |
| Restricted item, signed out | "Sign in to view this content", with *Sign in* returning to the item | 401 from the API, prompt on the page |
| Missing item or draft | A "not found" page with a way back | 404 |
| Reader on an editor page | "You do not have access to this page", with who to ask | 403 |
| CMS down | "Content is temporarily unavailable", with `Retry-After` | 503 |
| Form errors | An error summary that takes focus and links to each field, plus inline messages | 422 from the API |
| Editing | The submit button names the outcome (*Save draft*, *Publish*, *Save changes*) and changes with the status. Leaving with unsaved changes asks first. The summary counts its characters | |
| Saving | The submit button shows it is busy and can't be pressed twice | |
| Saved | Full reload of the item with a confirmation that takes focus: what happened (*Published*, *Saved as draft*, *Changes published*, *Draft saved*), who can read it, and where to go next | 201 / 200 |
| Editor viewing an item | A bar above the item says who can open it: *Draft* (editors only), *Signed-in only*, or *Published* (everyone), with *Edit* | 200 |
| Signing in | A *Show password* checkbox unmasks the password, and it is masked again before the form is sent | |
| Reading an item | Up to three more items in the same category, a link to the whole category, and *Back to results*, which returns to the last listing (remembered for the browser tab only) | 200 |
| Dashboard filter with no match | "Nothing matches …", with *Clear search* and *Create content* | 200 |

<div class="ux-gallery">
  <figure><img src="../screenshots/s09-detail.png" alt="Item detail: title, metadata, image, body, tags and the PDF download" loading="lazy" /><figcaption>Item detail</figcaption></figure>
  <figure><img src="../screenshots/ux-empty-search.png" alt="No results: what to try next" loading="lazy" /><figcaption>No results: what to try next</figcaption></figure>
  <figure><img src="../screenshots/ux-restricted-prompt.png" alt="Restricted item: sign in to view" loading="lazy" /><figcaption>Restricted item: sign in to view</figcaption></figure>
  <figure><img src="../screenshots/ux-form-errors.png" alt="Form errors: summary with links to each field" loading="lazy" /><figcaption>Form errors: summary with links to each field</figcaption></figure>
  <figure><img src="../screenshots/ux-forbidden.png" alt="Reader on an editor page: 403" loading="lazy" /><figcaption>Reader on an editor page: 403</figcaption></figure>
  <figure><img src="../screenshots/ux-save-confirmation.png" alt="Saved: a confirmation that says what happened, who can read the item and where to go next" loading="lazy" /><figcaption>Saved: what happened and who can read it</figcaption></figure>
  <figure><img src="../screenshots/ux-editor-dashboard.png" alt="Editor dashboard: every item, drafts included" loading="lazy" /><figcaption>Editor dashboard: every item, drafts included</figcaption></figure>
  <figure><img src="../screenshots/ux-mobile-results.png" alt="Search results on a phone" loading="lazy" /><figcaption>Search results on a phone</figcaption></figure>
  <figure><img src="../screenshots/ux-api-docs.png" alt="API reference at /api-docs" loading="lazy" /><figcaption>API reference at /api-docs, built from the OpenAPI document</figcaption></figure>
</div>

## Content design

- **Plain, specific messages** that start with what to do: "Enter a title", "Choose a
  category". Not "Title is required" or "Invalid input".
- **Hints before errors:** field hints ("One or two sentences shown in listings. At most 1000
  characters.") prevent most errors before they happen.
- **Say who can see it, not the system's term.** The access level `restricted` appears in the
  interface as "Signed-in only", which tells readers and editors who can open the item.
- **"(required)" in the label**, not an asterisk, so the meaning doesn't depend on seeing
  a symbol.
- **One schema, one set of messages:** the browser form and the API use the same zod schema,
  so a rule never says one thing in the form and another from the server.

## Accessibility (WCAG 2.2 AA)

| Area | How |
|---|---|
| Structure | Landmarks (`header`, `nav`, `main`, `footer`), one `h1` per page, a logical heading order, and a **skip link** to the main content |
| Keyboard | Everything works without a mouse. Focus is always visible |
| Forms | Every control has a `<label>`. Hints and errors are linked with `aria-describedby`, invalid fields are marked `aria-invalid`, and the error summary takes focus |
| Announcements | The result count is an `aria-live` region, so screen-reader users hear "3 results" after a search. Save and status notices use `role="status"` |
| Search | A `role="search"` landmark with a labelled keyword field and category select |
| Pagination | `nav` labelled "Pagination", the current page marked `aria-current`, and visually hidden text ("Page 2") |
| Target size | Radio buttons are 24 px, meeting WCAG 2.2's 2.5.8 target size |
| Images | Alt text is required on upload and shown on the detail page. On listing cards the image is decorative (`alt=""`): the linked title already names the item. Decorative icons are `aria-hidden` |

How this is tested, and the latest results, are on the [Accessibility](./accessibility.md) page.

## Known gaps

- **Body editing is a plain HTML text area.** An accessible rich-text editor was out of reach
  for the deadline ([D29](../decisions.md#d29)).
- **Alt text** can only be changed together with a new image upload (D29).
- **No user research or usability testing**: the journeys come from the brief's roles, not
  from observed users.
- **No visual regression tests.** Layer 7 of the testing strategy was optional and not built.
- **Only automated and keyboard accessibility checks.** No screen-reader walkthrough (NVDA or
  VoiceOver) has been recorded. [Accessibility](./accessibility.md#what-automated-checks-cannot-tell)
  lists what still needs a person.
