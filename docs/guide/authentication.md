# Authentication and sessions

**Goal:** users sign in on the frontend, Drupal knows exactly who is calling on every
request, and **the browser never holds a readable token**: the tokens travel only inside an
encrypted `HttpOnly` cookie that page scripts cannot read and only the server can decrypt.

## Two ways in

| Caller | Credential | Used by |
|---|---|---|
| Browser | `kh_session` cookie: encrypted, `HttpOnly`, `SameSite=Lax` | the Next.js frontend |
| Another app | `Authorization: Bearer <token>`, from its own OAuth client | other websites and apps |

Either way, the BFF ends up holding a **Drupal OAuth token for that user** and calls Drupal
with it. Drupal applies that user's roles and grants. The BFF never uses a privileged
service account to read content.

## Sign-in

```mermaid
sequenceDiagram
  participant B as Browser
  participant F as Next.js BFF
  participant D as Drupal (Simple OAuth)
  B->>F: POST /api/v1/auth/login {username, password} + Origin
  F->>F: Origin must equal FRONTEND_PUBLIC_URL (login CSRF)
  F->>D: POST /oauth/token (password grant, client frontend-bff)
  D-->>F: access token (15 min) + refresh token (14 days)
  F->>D: GET /oauth/debug (which roles does this token carry?)
  F->>F: administrator? refuse with 403 admin_use_cms
  F-->>B: 200 {name, roles} + Set-Cookie kh_session (AES-256-GCM)
```

- **Roles come from scopes.** Each OAuth client has default scopes (`knowledge:reader`,
  `knowledge:editor`). Simple OAuth still limits a token to roles the user actually holds
  ([D24](../decisions.md#d24--password-grant-via-simple_oauth_password_grant-with-consumer-default-scopes-accepted)).
- **Administrators are refused** by the frontend. They work in the Drupal admin UI only.

## The session cookie

[`frontend/lib/auth/session.ts`](../../frontend/lib/auth/session.ts) seals the tokens with
AES-256-GCM from Node's built-in `crypto`. One standard primitive gives both confidentiality and
integrity, with no extra dependency and no session store
([D27](../decisions.md#d27--bff-session-aes-256-gcm-cookie-with-node-crypto-revocation-in-memory-accepted)).

| Property | Value |
|---|---|
| Format | `v1.<iv>.<ciphertext>.<tag>` (base64url) |
| Key | SHA-256 of `SESSION_SECRET` (at least 32 characters) |
| Flags | `HttpOnly; SameSite=Lax; Path=/`, plus `Secure` when the site is served over HTTPS |
| Lifetime | 14 days, the same as the refresh token |

## Refresh and sign-out

- **Refresh:** when the access token is within 30 seconds of expiry, it is refreshed once,
  for pages in `proxy.ts` and for API calls in the API wrapper. The renewed cookie goes back
  to the browser. If the refresh fails, the cookie is cleared and the caller gets 401 (or is
  treated as anonymous on the login and logout routes).
- **Sign-out:** Simple OAuth 6 has no revocation endpoint. Each session has a random id, and
  logout puts that id on a revocation list, so a copied cookie stops working.

::: warning Trade-off
The revocation list lives in process memory. With several frontend instances, or after a
restart, a copied cookie would work again until its refresh token expires. A shared store
(Redis) is the step for a multi-instance deployment. The Drupal tokens of a logged-out
session never left the server.
:::

## CSRF

Any state-changing request authenticated **by cookie** must carry an `Origin` header equal to
`FRONTEND_PUBLIC_URL`. A missing `Origin` is refused too. Bearer requests have no
ambient credential, so they skip the check. `SameSite=Lax` is a second layer.

## Why the password grant

The textbook flow is authorization code + PKCE, with Drupal as the authorization server. The
password grant is deprecated in OAuth 2.1 because the client sees the user's password. Here
that client is our own server-side BFF, the password goes straight to Drupal, and nothing
reaches the browser. That keeps the risk low enough for the deadline. Moving to PKCE means a
redirect to Drupal's login page and a callback route in the BFF; the session cookie, the
API contract and the access rules stay as they are ([D5](../decisions.md#d5--authentication-flow-accepted)).

## Where it's tested

`tests/integration/auth.test.ts`: login, wrong password, admin refusal, refresh,
logout-then-replay, foreign `Origin`. E2E journeys E2E-03 (reader), E2E-06 (sign-out) and
E2E-07 (keyboard-only sign-in). Spec: [S06](../specs/S06-authentication.md).
