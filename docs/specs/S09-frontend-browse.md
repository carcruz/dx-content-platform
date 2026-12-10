# S09: Frontend: listing, search, detail

**Lane:** Frontend · **Wave:** 1 · **Depends on:** S01 (contract; works against a mock until S07 lands) · **Requirements:** R-FE-01..08, R-FE-15, R-FE-16, R-DOC-01..09

## Goal
An accessible Next.js frontend, built on the EMBL-EBI Visual Framework, that lets anyone browse, search and read content, with all data fetched on the server.

## Current state
A Next.js 16.4.6 scaffold is on `main` (App Router, TypeScript strict, ESLint, Prettier, Vitest + Testing Library, standalone output, multi-stage non-root Dockerfile, `/api/health` and `/api/health/ready`). Build the pages on top of it. The image is currently 293 MB, so AC-S09-10 (under 250 MB) still needs work. Read `frontend/AGENTS.md`: Next.js 16 differs from older versions, and its docs ship in `node_modules/next/dist/docs/`.

## Owns
`frontend/` except the `app/api/` and `lib/api/` and `lib/auth/` folders (S06–S08) and the `app/editor/` and `app/login/` folders (S10): `frontend/Dockerfile`, `frontend/.dockerignore`, `frontend/package.json` + lockfile, `frontend/app/(public)/`, `frontend/components/`, `frontend/styles/`

## Pages

| Route | Content |
|---|---|
| `/` | Listing: search box, category filter, result count, cards, pagination |
| `/knowledge/[id]` | Detail: title, metadata, image, body, tags, PDF download, last updated |
| `not-found`, `error` | VF-styled 404 and error pages |

- The listing state lives entirely in the URL (`?q=&category=&page=`). Pages are server-rendered; the search form is a plain `GET` form, so it works without JavaScript.
- Pages call the API layer **in process** (the same `lib/api` functions the route handlers use), not over HTTP to themselves.
- Restricted items opened by an anonymous user: a "Sign in to view this content" page with a link to `/login?next=…` (based on the 401 from S07).
- A badge shows "Restricted" for readers and editors, and "Draft" for editors.
- Category chips under the search box filter in one click and keep `q`. An *All* chip comes
  first and is marked `aria-current` when no category is chosen. The chosen chip shows a ✕
  and links to the same search without the category, so a second click turns the filter
  off; screen readers hear "{Category}, selected. Remove filter". Other chips switch the
  filter to their category.

## Visual Framework
VF 2.x CSS and components from npm (`@visual-framework/vf-*`, pinned). Global header and footer, `vf-card`, `vf-form`, `vf-pagination`, `vf-badge`. Fonts are self-hosted (no runtime CDN), so the stack runs offline.

## Accessibility (WCAG 2.2 AA)
- Landmarks, a skip link, one `<h1>` per page, and a logical heading order.
- The search input and the category `<select>` have visible labels. The result count is in an `aria-live="polite"` region.
- Pagination is a `<nav aria-label="Pagination">` with `aria-current="page"`.
- Images use the API's alt text; decorative images get `alt=""`.
- Visible focus on every interactive element. Targets are at least 24×24 px (2.5.8).
- Dates use `<time datetime>`.

## Docker
Multi-stage: `deps` (`npm ci`), `build` (`next build`, standalone output), `runtime` (`node:24.23.0-alpine3.23`, copying only `.next/standalone`, `.next/static` and `public`), running as the `node` user, with a `HEALTHCHECK` on `/api/health`.

## Acceptance criteria
- **AC-S09-01** The listing shows title, summary, featured image (if any), category, content owner and published date for each item (R-FE-01).
- **AC-S09-02** Searching "genome" as anonymous shows "3 results", and the URL contains `q=genome`.
- **AC-S09-03** Searching "zebrafish" shows a helpful empty state with a clear-search link. The count reads "0 results".
- **AC-S09-04** Choosing a category filters the results and keeps any `q`. Clearing the filter restores the full list.
- **AC-S09-05** Pagination moves between pages, and the current page is marked `aria-current`. With JavaScript disabled, search, filter and paginate still work.
- **AC-S09-06** The detail page shows body, image, tags, the PDF link (if any) and the last-updated date.
- **AC-S09-07** An anonymous user opening a restricted item sees the sign-in prompt, not the content.
- **AC-S09-08** A missing id shows the 404 page with status 404.
- **AC-S09-09** axe reports no serious or critical violations on the listing, the empty state, the detail page and the 404 page.
- **AC-S09-10** The final image is under 250 MB, runs as non-root, and passes hadolint.
- **AC-S09-11** With the CMS down, the listing renders the error page (no stack trace) with HTTP 503.
- **AC-S09-12** The category chips can be turned off where they are: *All* is current when no category is chosen, and the chosen chip, named "selected. Remove filter" with a visible ✕, leads to the same search without the category.

## Tasks
- [x] Next.js scaffold (App Router, TypeScript strict, ESLint, Prettier).
- [x] An API mock for Wave 1, switched on with `API_MOCK=1`. Built as an in-process mock of `lib/api/knowledge` (`frontend/lib/mock/`) serving the seed fixture with the S05/S07 rules, instead of MSW/Prism: pages call the API layer in process, so there is no HTTP to intercept.
- [x] VF integration, layout, header and footer.
- [x] Listing, detail, empty, error and 404 states.
- [x] Component tests for the card, the pagination and the result count (unit layer).
- [x] Dockerfile and `.dockerignore`.
- [x] Tests: E2E-01 and E2E-02 cover AC-S09-01..08. axe for 09. Integration tests for 10 (size, non-root) and 11. hadolint (v2.12.0) passes locally; the CI hadolint job belongs to S12.
