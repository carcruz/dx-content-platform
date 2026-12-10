import Link from 'next/link';
import type { Term } from '@/lib/api/types';
import { listingHref } from './listing-url';

/**
 * One-click category filters under the search box (spec S09, AC-S09-04 and AC-S09-12).
 * Each keeps the keyword. "All" is current when no category is chosen; the chosen chip
 * shows a ✕ and links to the same search without the category, so it turns the filter off.
 */
export function CategoryChips({
  categories,
  q,
  category,
}: {
  categories: Term[];
  q?: string;
  category?: string;
}) {
  return (
    <nav className="kh-quick-cats" aria-label="Categories">
      <ul className="kh-quick-cats__list">
        <li>
          <Link
            className="kh-quick-cats__link"
            href={listingHref({ q })}
            aria-current={category ? undefined : 'page'}
          >
            All
          </Link>
        </li>
        {categories.map((c) => {
          const chosen = c.id === category;
          return (
            <li key={c.id}>
              <Link
                className={`kh-quick-cats__link${chosen ? ' kh-quick-cats__link--chosen' : ''}`}
                href={listingHref({ q, category: chosen ? undefined : c.id })}
                aria-label={chosen ? `${c.name}, selected. Remove filter` : undefined}
              >
                {c.name}
                {chosen && (
                  <span className="kh-quick-cats__remove" aria-hidden="true">
                    ✕
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
