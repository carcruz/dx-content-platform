/** "3 results" / "1 result" / "0 results". */
export const resultLabel = (total: number): string =>
  `${total} ${total === 1 ? 'result' : 'results'}`;

/**
 * The result count, in a polite live region so a change of results is announced
 * (S09 accessibility, WCAG 4.1.3).
 */
export function ResultCount({
  total,
  q,
  categoryName,
  page,
  totalPages,
}: {
  total: number;
  q?: string;
  categoryName?: string;
  page: number;
  totalPages: number;
}) {
  return (
    <p id="result-count" className="kh-result-count" aria-live="polite" aria-atomic="true">
      <strong>{resultLabel(total)}</strong>
      {q && <> for “{q}”</>}
      {categoryName && <> in {categoryName}</>}
      {totalPages > 1 && page <= totalPages && (
        <span className="kh-result-count__page">
          {' '}
          · page {page} of {totalPages}
        </span>
      )}
    </p>
  );
}
