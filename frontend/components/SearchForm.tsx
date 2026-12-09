import type { Term } from '@/lib/api/types';

/**
 * Keyword + category search as a plain GET form to "/", so it works without JavaScript
 * and every state is a shareable URL (S09). Submitting starts again at page 1.
 */
export function SearchForm({
  q,
  category,
  categories,
}: {
  q?: string;
  category?: string;
  categories: Term[];
}) {
  return (
    <form action="/" method="get" role="search" className="vf-form kh-search" aria-label="Content">
      <div className="vf-form__item kh-search__keyword">
        <label className="vf-form__label" htmlFor="search-q">
          Search
        </label>
        <input
          id="search-q"
          name="q"
          type="search"
          className="vf-form__input"
          defaultValue={q ?? ''}
          placeholder="Keyword in title or summary"
          maxLength={100}
          aria-describedby="search-q-help"
          autoComplete="off"
        />
        <p id="search-q-help" className="vf-form__helper">
          At least 2 characters.
        </p>
      </div>
      <div className="vf-form__item kh-search__category">
        <label className="vf-form__label" htmlFor="search-category">
          Category
        </label>
        <select
          id="search-category"
          name="category"
          className="vf-form__select"
          defaultValue={category ?? ''}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="kh-search__actions">
        <button type="submit" className="vf-button vf-button--primary">
          Search
        </button>
      </div>
    </form>
  );
}
