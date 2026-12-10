import { NextResponse, type NextRequest } from 'next/server';
import { resolveSession } from '@/lib/auth/current';
import { SESSION_COOKIE } from '@/lib/auth/session';
import { cmsPublicUrl } from '@/lib/api/config';
import { checkReadiness } from '@/lib/health';
import { contentSecurityPolicy, newNonce } from '@/lib/security-headers';

// Runs before rendering (Next.js 16 Proxy, Node.js runtime).
//
// AC-S09-11: when the CMS is down, content pages must answer HTTP 503 with the
// VF error page. A status code cannot change once a page starts streaming, so the
// check happens here: if the CMS does not answer its /health, the request is answered
// with the /unavailable page and status 503. The probe result is cached briefly, so a
// burst of requests costs one probe. With API_MOCK=1 pages do not depend on the CMS,
// so no check is made.

const TTL_MS = 2_000;
let last: { ok: boolean; at: number } | undefined;

async function cmsReachable(): Promise<boolean> {
  if (last && Date.now() - last.at < TTL_MS) return last.ok;
  const result = await checkReadiness(
    process.env.CMS_INTERNAL_URL ?? 'http://cms:8080',
    fetch,
    2_000,
  );
  last = { ok: result.status === 'ok', at: Date.now() };
  return last.ok;
}

// NextResponse.rewrite() does not carry a custom status for pages, so the proxy answers
// itself with the prerendered /unavailable page. Scripts are stripped: the page is
// static, needs no hydration, and must not hydrate under a different URL.
let unavailableHtml: string | undefined;
const FALLBACK_HTML =
  '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Content temporarily unavailable</title></head>' +
  '<body><main><h1>Content is temporarily unavailable</h1><p>Please try again in a minute.</p>' +
  '<p><a href="/">Go to the home page</a></p></main></body></html>';

async function unavailablePage(): Promise<string> {
  if (unavailableHtml) return unavailableHtml;
  try {
    const res = await fetch(`http://127.0.0.1:${process.env.PORT ?? '3000'}/unavailable`, {
      signal: AbortSignal.timeout(2_000),
    });
    if (!res.ok) return FALLBACK_HTML;
    unavailableHtml = (await res.text())
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<link\b[^>]*\bas="script"[^>]*>/gi, '');
    return unavailableHtml;
  } catch {
    return FALLBACK_HTML;
  }
}

/** The Cookie header with `kh_session` replaced (or removed when `value` is null). */
function withSessionCookie(header: string | null, value: string | null): string {
  const others = (header ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c && !c.startsWith(`${SESSION_COOKIE}=`));
  return [...others, ...(value ? [`${SESSION_COOKIE}=${value}`] : [])].join('; ');
}

// Spec S06/S10: pages cannot set cookies while rendering, so the session is refreshed
// here, before rendering. The renewed cookie goes to the browser (Set-Cookie) and to the
// page being rendered (the forwarded Cookie header). An unusable session is cleared.
// Then /editor/* needs a session: anonymous visitors go to /login?next=… (the role
// check, 403 for readers, is in the editor pages themselves).
// D38: every page gets a Content-Security-Policy with a fresh nonce. Next.js reads the
// nonce from the request's CSP header and puts it on the scripts it renders.
function pagePolicy(): string {
  return contentSecurityPolicy({
    nonce: newNonce(),
    cmsPublicUrl: cmsPublicUrl(),
    dev: process.env.NODE_ENV === 'development',
    https: (process.env.FRONTEND_PUBLIC_URL ?? '').startsWith('https:'),
  });
}

/** Continue to the page, with the CSP on the request (for the nonce) and the response. */
function next(request: NextRequest, csp: string, cookieHeader?: string): NextResponse {
  const headers = new Headers(request.headers);
  headers.set('content-security-policy', csp);
  if (cookieHeader !== undefined) headers.set('cookie', cookieHeader);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

/** The pages that depend on the session and the CMS (S06, S09, S10). */
const CONTENT_PAGE = /^\/(?:$|knowledge(?:\/|$)|editor(?:\/|$)|login$)/;

export async function proxy(request: NextRequest) {
  const csp = pagePolicy();
  const { pathname, search } = request.nextUrl;
  // Other pages (/api-docs, /unavailable, not found) only need the policy.
  if (!CONTENT_PAGE.test(pathname)) return next(request, csp);

  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  let resolved: Awaited<ReturnType<typeof resolveSession>> = { session: null, invalid: false };
  try {
    resolved = await resolveSession(cookie);
  } catch {
    // CMS unreachable during a refresh: render as anonymous; the CMS check below answers.
    resolved = { session: null, invalid: false };
  }

  if (pathname.startsWith('/editor') && !resolved.session) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', `${pathname}${search}`);
    const res = NextResponse.redirect(login, 303);
    if (resolved.setCookie) res.headers.append('Set-Cookie', resolved.setCookie);
    return res;
  }

  if (process.env.API_MOCK !== '1' && !(await cmsReachable())) {
    return new NextResponse(await unavailablePage(), {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': '30',
        'Content-Security-Policy': csp,
      },
    });
  }

  if (!resolved.setCookie) return next(request, csp);
  const res = next(
    request,
    csp,
    withSessionCookie(request.headers.get('cookie'), resolved.sealed ?? null),
  );
  res.headers.append('Set-Cookie', resolved.setCookie);
  return res;
}

export const config = {
  // Pages only: API routes resolve the session and report their own 503 (S07), health
  // stays independent, and static files and /tips (a form post that redirects) need no
  // policy.
  matcher: ['/((?!api/|_next/static|_next/image|icon.svg|favicon.ico|tips).*)'],
};
