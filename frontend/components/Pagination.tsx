import Link from 'next/link';
import { listingHref, type ListingState } from './listing-url';

/**
 * Page numbers to show: first, last, and a window around the current page, with
 * `null` marking a gap ("…"). E.g. current 6 of 12 → [1, null, 5, 6, 7, null, 12].
 */
export function pageWindow(current: number, total: number, radius = 1): (number | null)[] {
  const pages = new Set<number>([1, total]);
  for (let p = current - radius; p <= current + radius; p++) {
    if (p >= 1 && p <= total) pages.add(p);
  }
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

const Chevron = ({ direction }: { direction: 'left' | 'right' }) => (
  <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <path
      d={direction === 'left' ? 'M11.5 5.5L6.5 10.5L11.5 15.5' : 'M8.5 5.5L13.5 10.5L8.5 15.5'}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** VF pagination as plain links, so it works without JavaScript (AC-S09-05). */
export function Pagination({
  state,
  totalPages,
}: {
  state: Omit<ListingState, 'page'> & { page: number };
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  const { page } = state;
  const href = (p: number) => listingHref({ ...state, page: p });

  return (
    <nav className="vf-pagination kh-pagination" aria-label="Pagination">
      <ul className="vf-pagination__list">
        {page > 1 && (
          <li className="vf-pagination__item vf-pagination__item--previous-page">
            <Link
              href={href(page - 1)}
              className="vf-pagination__link"
              rel="prev"
              aria-label="Previous page"
            >
              <Chevron direction="left" />
              <span>Previous</span>
            </Link>
          </li>
        )}
        {pageWindow(page, totalPages).map((p, i) =>
          p === null ? (
            <li key={`gap-${i}`} className="vf-pagination__item" aria-hidden="true">
              <span className="vf-pagination__label">…</span>
            </li>
          ) : p === page ? (
            <li key={p} className="vf-pagination__item vf-pagination__item--is-active">
              <span className="vf-pagination__label" aria-current="page">
                <span className="vf-u-sr-only">Page </span>
                {p}
              </span>
            </li>
          ) : (
            <li key={p} className="vf-pagination__item">
              <Link href={href(p)} className="vf-pagination__link" aria-label={`Page ${p}`}>
                {p}
              </Link>
            </li>
          ),
        )}
        {page < totalPages && (
          <li className="vf-pagination__item vf-pagination__item--next-page">
            <Link
              href={href(page + 1)}
              className="vf-pagination__link"
              rel="next"
              aria-label="Next page"
            >
              <span>Next</span>
              <Chevron direction="right" />
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
