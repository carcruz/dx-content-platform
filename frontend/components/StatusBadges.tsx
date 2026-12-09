import type { KnowledgeSummary } from '@/lib/api/types';

/**
 * "Signed-in only" (access level `restricted`) and "Draft" markers. Anonymous users never receive such items from the
 * API, so these only ever show for readers and editors (S09). Text, not colour, carries
 * the meaning (WCAG 1.4.1).
 */
export function StatusBadges({ item }: { item: Pick<KnowledgeSummary, 'accessLevel' | 'status'> }) {
  if (item.accessLevel !== 'restricted' && item.status !== 'draft') return null;
  return (
    <span className="kh-badges">
      {item.accessLevel === 'restricted' && (
        <span className="vf-badge vf-badge--secondary kh-badge--restricted">Signed-in only</span>
      )}
      {item.status === 'draft' && (
        <span className="vf-badge vf-badge--tertiary kh-badge--draft">Draft</span>
      )}
    </span>
  );
}
