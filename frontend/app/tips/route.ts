import { cookies } from 'next/headers';
import { ownOrigin } from '@/lib/api/http';
import { safeNext } from '@/lib/safe-next';
import {
  isTipsRole,
  nextHiddenTips,
  parseHiddenTips,
  TIPS_COOKIE,
  tipsSetCookie,
} from '@/lib/tips';

/**
 * POST /tips (decision D34): hide one role's welcome tips (`role`), or show them all again
 * (`action=show`). A plain form post, so it works without JavaScript: the answer is a 303
 * back to `next`. The script on the page asks for JSON instead and gets a 204.
 * Same-origin only, like every other cookie write (S06).
 */
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== ownOrigin()) return new Response(null, { status: 403 });

  const form = await request.formData();
  const role = form.get('role');
  const show = form.get('action') === 'show';
  if (!show && !isTipsRole(role)) return new Response(null, { status: 400 });

  const current = parseHiddenTips((await cookies()).get(TIPS_COOKIE)?.value);
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Set-Cookie': tipsSetCookie(nextHiddenTips(current, show ? null : (role as never))),
  });
  if (request.headers.get('accept')?.includes('application/json')) {
    return new Response(null, { status: 204, headers });
  }
  headers.set('Location', safeNext(form.get('next')));
  return new Response(null, { status: 303, headers });
}
