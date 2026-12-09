// Shared by the server page (reads ?saved=) and the client notice, so not a client module.
import type { KnowledgeSummary } from '@/lib/api/types';

export type SaveOutcome = 'created' | 'updated';

/** `?saved=` after the editor form redirects here. `1` is the older form of `updated`. */
export function parseSaveOutcome(value: string | string[] | undefined): SaveOutcome | null {
  if (value === 'created') return 'created';
  if (value === 'updated' || value === '1') return 'updated';
  return null;
}

/** What happened, in the words of the action the editor chose. */
export function saveHeading(outcome: SaveOutcome, item: Pick<KnowledgeSummary, 'status'>): string {
  if (item.status === 'draft') return outcome === 'created' ? 'Saved as draft' : 'Draft saved';
  return outcome === 'created' ? 'Published' : 'Changes published';
}
