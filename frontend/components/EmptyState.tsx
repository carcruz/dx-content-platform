import Link from 'next/link';
import { listingHref } from './listing-url';

/** Shown when a search or filter has no results (AC-S09-03). */
export function EmptyState({ q, category }: { q?: string; category?: string }) {
  return (
    <div className="kh-empty">
      <h2 className="kh-empty__heading">
        {q ? <>No content matches “{q}”</> : <>No content in this category yet</>}
      </h2>
      <ul className="kh-empty__tips">
        {q && <li>Check the spelling, or try a shorter or more general keyword.</li>}
        {q && <li>Search looks at titles and summaries.</li>}
        {category && <li>Try another category, or search across all of them.</li>}
      </ul>
      <p className="kh-empty__actions">
        {q && (
          <Link
            className="vf-button vf-button--secondary vf-button--sm"
            href={listingHref({ category })}
          >
            Clear search
          </Link>
        )}
        {(q || category) && (
          <Link className="vf-button vf-button--tertiary vf-button--sm" href="/">
            Browse all content
          </Link>
        )}
      </p>
    </div>
  );
}
