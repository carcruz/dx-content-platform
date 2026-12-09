# S06: Authentication (OAuth + BFF session)

**Lane:** API · **Wave:** 2 · **Depends on:** S02, S07 · **Requirements:** R-API-08, R-FE-13, R-CMS-10
**Decision dependency:** D5 (default below: password grant, server side only)

## Goal
Users log in through the frontend. The Next.js server holds the Drupal access token; the browser only ever sees an httpOnly session cookie. Other consumers (apps, other sites) can call `/api/v1` with a bearer token from their own OAuth client.

## Owns
`frontend/lib/auth/`, `frontend/app/api/v1/auth/`, `frontend/proxy.ts` (named `middleware.ts` before Next.js 16), `cms/config/sync/simple_oauth.*` and the consumer entity creation in `cms/scripts/oauth.php` (coordinate with the CMS lane)

## Design
- Simple OAuth consumer `frontend-bff` is confidential, with the secret from `.env`. It is created by `init.sh`. Keys are generated into the `cms-keys` volume, never committed.
- `POST /api/v1/auth/login {username, password}`: the BFF calls Drupal `/oauth/token` with the password grant (D5), then fetches the user's roles.
  - It stores `{accessToken, refreshToken, expiresAt, user:{name, roles}}` in an encrypted, signed cookie session named `kh_session` (`SESSION_SECRET`): `HttpOnly; SameSite=Lax; Path=/`, and `Secure` when the frontend runs over HTTPS.
- Expired access token: the BFF refreshes it once. If the refresh fails, the session is cleared and the response is 401.
- `POST /api/v1/auth/logout`: clears the session (and revokes the token if supported). Returns 204.
- `GET /api/v1/auth/me`: 200 `{name, roles}` or 401.
- **Bearer passthrough:** a request carrying `Authorization: Bearer <token>` is forwarded to Drupal as-is. This is how other channels use the API.
- **CSRF:** state-changing routes check that `Origin` equals `FRONTEND_PUBLIC_URL` for cookie-authenticated requests, and reject the request with 403 otherwise. Bearer requests skip this check.
- **Administrator:** the `administrator` role cannot log in through the frontend. It gets 403 `admin_use_cms` (R-AUTH-02).
- Login failures return 401 `invalid_credentials`, with no hint about which part was wrong.

## Acceptance criteria
- **AC-S06-01** A valid reader or editor login returns 200 with `{name, roles}` and sets an `HttpOnly` cookie. The response body never contains a token.
- **AC-S06-02** Wrong credentials return 401 `invalid_credentials`. A malformed body returns 400 or 422.
- **AC-S06-03** `GET /auth/me` with the cookie returns the user. Without it, the response is 401.
- **AC-S06-04** After logout, the same cookie gets 401 from `/auth/me`.
- **AC-S06-05** A cookie-authenticated POST from a different `Origin` returns 403.
- **AC-S06-06** A bearer token obtained directly from Drupal by a second OAuth client works against `/api/v1` with the same access results as a cookie session (multi-consumer support).
- **AC-S06-07** An `admin` login through the frontend returns 403 `admin_use_cms`.
- **AC-S06-08** An expired access token with a valid refresh token renews transparently. An invalid refresh token gives 401 and clears the cookie.
- **AC-S06-09** The OAuth keys and client secret are not in the image and not in git.

## Tasks
- [x] Simple OAuth config, key generation, and consumer creation in `init.sh`.
- [x] Session helper: AES-256-GCM with Node's crypto, no new dependency (D27).
- [x] Auth route handlers and the proxy (`frontend/proxy.ts`, Next.js 16's renamed middleware).
- [x] A second consumer `other-channel` for AC-S06-06 (test-only secret in `.env.example`).
- [x] Tests: AC-S06-01..09 in `tests/integration/auth.test.ts`. AC-S06-09 is a CI grep plus an image inspection.
