# S15: Security headers and Content-Security-Policy

**Lane:** Frontend · **Wave:** 3 · **Depends on:** S06, S09 · **Requirements:** R-FE-13, R-DOC-07 · **Decision:** [D38](../decisions.md#d38--a-nonce-based-content-security-policy-and-security-headers-set-by-nextjs-accepted)

## Goal
A second line of defence behind the body sanitiser (AC-S07-12): even if markup got into a
page, it could not run script, load a plugin, change the base URL, post a form to another
site or put the page in a frame. The headers come from Next.js itself, so a local stack,
the demo and any other host get the same protection.

## Owns
`frontend/lib/security-headers.ts`, the policy part of `frontend/proxy.ts`, and the
`headers()` entry in `frontend/next.config.ts`.

## Behaviour
- Every page response carries a `Content-Security-Policy` with a fresh nonce. Next.js puts
  the nonce on the scripts it renders; any other script is blocked. No `'unsafe-inline'` or
  `'unsafe-eval'` for scripts in production.
- Styles allow inline styles (the overview positions bands with inline custom properties).
- Images may come from this site and the CMS's public origin only.
- Every response, pages and API, carries `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` and a
  `Permissions-Policy` that turns off camera, microphone and location.
- HSTS stays at the HTTPS edge (Caddy on the demo).

## Acceptance criteria
- **AC-S15-01** The policy lets only nonce-bearing scripts run (no `'unsafe-inline'`, no
  `'unsafe-eval'` in production) and sets `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'` and `frame-ancestors 'none'` (unit tests).
- **AC-S15-02** Every page response, signed in or not, carries the policy, and two requests
  get different nonces.
- **AC-S15-03** Pages, API responses and errors carry `nosniff`, `X-Frame-Options: DENY` and
  the referrer policy.
- **AC-S15-04** Under the policy the pages work: the home page, an item, sign-in, the editor
  form and the API reference load with no policy violation, and search and sign-in still
  work in the browser.

## Tasks
- [x] Policy and headers with unit tests (AC-S15-01).
- [x] Proxy and `next.config.ts` wiring; integration tests (AC-S15-02, AC-S15-03).
- [x] E2E check for violations (AC-S15-04).
- [x] D38, guides and README.
