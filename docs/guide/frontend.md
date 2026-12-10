# Frontend

Next.js 16 (App Router, React 19, TypeScript strict), styled with the **EMBL-EBI Visual
Framework 2** (pinned `@visual-framework/*` packages). The same app serves the pages and the
`/api/v1` route handlers.

## Pages

| Route | What | Who |
|---|---|---|
| `/` | Overview of published content (unfiltered first page only), then the listing with keyword search, category filter, pagination and result count | everyone (what they may see) |
| `/knowledge/{id}` | Detail: body, image, tags, PDF download, status badges | per access rules; anonymous users get a "sign in to view" prompt for signed-in-only items |
| `/login` | Sign-in form | anonymous |
| `/editor` | Editor dashboard: all items including drafts, with search and a status filter | editor |
| `/api-docs` | API reference, built from the OpenAPI document | everyone |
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
4. **Content-Security-Policy:** every page gets a policy with a fresh nonce (below).

## Security headers

A second line of defence behind the body sanitiser: even if markup got into a page, it could
not run script, load a plugin, post a form to another site or put the page in a frame
([D38](../decisions.md#d38--a-nonce-based-content-security-policy-and-security-headers-set-by-nextjs-accepted),
[S15](../specs/S15-security-headers.md)).

| Header | Where | What it does |
|---|---|---|
| `Content-Security-Policy` | Pages, set in `proxy.ts` | Scripts run only with this response's nonce, which Next.js puts on its own scripts. No `'unsafe-inline'` or `'unsafe-eval'` for scripts. Images from this site and the CMS only. No plugins, no `<base>` changes, forms post only here, no framing |
| `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` | Every response, API included, set in `next.config.ts` | No MIME sniffing, no framing in older browsers, no full URLs leaked to other sites, no camera, microphone or location |
| `Strict-Transport-Security` | The HTTPS edge (Caddy on the demo) | Only meaningful over HTTPS |

Inline *styles* are allowed: the overview positions its bands with inline custom
properties. The editor form's validation library (zod) runs without code generation, so it
needs no `eval`. E2E-09 fails on any policy violation.

After sign-in, sign-out and a successful save, the browser does a full page load, so the
server-rendered header never shows a stale session.

## Design, accessibility and UX

Journeys per role, every empty, error and success state, content design, and how WCAG 2.2 AA
is built in and checked are covered in [Design and user experience](design-ux.md).

## The image

Multi-stage build to Next.js `standalone` output, on plain Alpine with the Node binary,
running as a non-root user, about 226 MB. The image optimiser is off (CMS images are served
as they are, with their dimensions), which keeps `sharp` out of the image.

## Developing without the CMS

`API_MOCK=1` serves content from a seed-backed in-memory copy instead of Drupal, so UI work
can happen without the full stack. The CMS health check is skipped in this mode.

Specs: [S09](../specs/S09-frontend-browse.md), [S10](../specs/S10-frontend-auth-editor.md), [S14](../specs/S14-frontend-overview.md).
