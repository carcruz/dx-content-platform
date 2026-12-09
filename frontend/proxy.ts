import { NextResponse } from 'next/server';
import { checkReadiness } from '@/lib/health';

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

export async function proxy() {
  if (process.env.API_MOCK === '1' || (await cmsReachable())) return NextResponse.next();
  return new NextResponse(await unavailablePage(), {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '30',
    },
  });
}

export const config = {
  // Content pages only: API routes report their own 503 (S07); health stays independent.
  matcher: ['/', '/knowledge/:path*'],
};
