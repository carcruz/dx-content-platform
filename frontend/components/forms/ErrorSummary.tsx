import type { Ref } from 'react';

export interface SummaryError {
  /** Id of the control to move focus to. */
  target: string;
  message: string;
}

/**
 * Error summary at the top of a form (S10, AC-S10-03). The form moves focus here on a
 * failed submit, so screen readers read the heading and the list; each entry links to its
 * field.
 */
export function ErrorSummary({
  errors,
  ref,
}: {
  errors: SummaryError[];
  ref?: Ref<HTMLDivElement>;
}) {
  if (errors.length === 0) return null;
  return (
    <div
      ref={ref}
      className="kh-alert kh-alert--error kh-error-summary"
      tabIndex={-1}
      aria-labelledby="error-summary-title"
      data-testid="error-summary"
    >
      <h2 id="error-summary-title" className="kh-error-summary__title">
        There {errors.length === 1 ? 'is a problem' : `are ${errors.length} problems`} with this
        form
      </h2>
      <ul className="kh-error-summary__list">
        {errors.map((e) => (
          <li key={`${e.target}:${e.message}`}>
            <a
              href={`#${e.target}`}
              onClick={(event) => {
                event.preventDefault();
                document.getElementById(e.target)?.focus();
              }}
            >
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
