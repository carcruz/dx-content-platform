import { forbidden, redirect } from 'next/navigation';
import type { Auth } from '@/lib/api/types';
import { currentAuth } from '@/lib/content';

/**
 * Editor pages (S10, AC-S10-02): anonymous -> /login?next=…, signed in without the editor
 * role -> the 403 page with HTTP 403. This only shapes the UI; every write is checked
 * again by the API and by Drupal (AC-S10-10).
 */
export async function requireEditorPage(path: string): Promise<Auth> {
  const auth = await currentAuth();
  if (auth.kind === 'anonymous') redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!auth.roles?.includes('editor')) forbidden();
  return auth;
}
