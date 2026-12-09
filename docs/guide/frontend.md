# Frontend

Next.js 16 (App Router, React 19, TypeScript strict), styled with the **EMBL-EBI Visual
Framework 2** (pinned `@visual-framework/*` packages). The same app serves the pages and the
`/api/v1` route handlers.

## Pages

| Route | What | Who |
|---|---|---|
| `/` | Listing with keyword search, category filter, pagination, result count | everyone (what they may see) |
| `/knowledge/{id}` | Detail: body, image, tags, PDF download, status badges | per access rules; anonymous users get a "sign in to read" prompt for restricted items |
| `/login` | Sign-in form | anonymous |
| `/editor` | Editor dashboard: all items including drafts | editor |
| `/editor/new`, `/editor/{id}/edit` | Create and edit form with image and PDF upload | editor |

## Rendering: real status codes first

Every page depends on who is calling and on the URL, so pages render **on the server, per
request**. Next.js Cache Components (partial prerendering) is turned off on purpose: it sends
a prerendered shell and commits to HTTP 200 before the page knows whether the item exists
([D20](../decisions.md#d20--frontend-rendering-real-status-codes-over-cache-components-accepted)).
That gives:

- a real **404** for a missing item (`notFound()` runs before streaming);
- a real **403** for a reader on `/editor/*` (`forbidden()`, behind Next.js's experimental
  `authInterrupts` flag, [D29](../decisions.md#d29--editor-ui-real-403-via-forbidden-session-handled-before-rendering-accepted));
- a real **503** when the CMS is down (below).

## `proxy.ts`: before every page

[`frontend/proxy.ts`](../../frontend/proxy.ts) runs before pages render. It handles the
things that can't happen once rendering has started:

1. **Session:** decrypt `kh_session`, refresh an expired token, and forward the renewed cookie
   both to the browser and to the page being rendered. An unusable cookie is cleared.
2. **Editor gate:** anonymous requests to `/editor/*` get a 303 to `/login?next=…` (local
   paths only, so there's no open redirect). The role check (403 for readers) happens again
   in the editor pages, and a third time in the API and Drupal on every write.
3. **CMS down:** it probes the CMS `/health` (cached for 2 seconds). On failure it answers
   **503** with a static "temporarily unavailable" page and `Retry-After`.

After sign-in, sign-out and a successful save, the browser does a full page load, so the
server-rendered header never shows a stale session.

## Accessibility (WCAG 2.2 AA)

- Semantic landmarks and headings, Visual Framework components, visible focus everywhere.
- Forms: every field has a label. Errors appear inline and in an **error summary** that takes
  focus, linked to the fields. Validation runs on blur and on submit with the same zod schema
  as the API.
- Radio buttons are 24 px to meet the WCAG 2.2 target-size criterion. The whole app can be used with the keyboard only.
- Proven by Playwright with **axe-core on every page visited** (fails on serious or critical
  violations), plus a keyboard-only journey (E2E-07).

The body field is a plain HTML text area. An accessible rich-text editor would have taken
longer than the deadline allowed, so it is listed as a next step.

## The image

Multi-stage build to Next.js `standalone` output, on plain Alpine with the Node binary,
running as a non-root user, about 226 MB. The image optimiser is off (CMS images are served
as they are, with their dimensions), which keeps `sharp` out of the image.

## Developing without the CMS

`API_MOCK=1` serves content from a seed-backed in-memory copy instead of Drupal, so UI work
can happen without the full stack. The CMS health check is skipped in this mode.

Specs: [S09](../specs/S09-frontend-browse.md), [S10](../specs/S10-frontend-auth-editor.md).
