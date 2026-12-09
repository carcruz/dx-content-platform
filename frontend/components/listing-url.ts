// The listing state lives entirely in the URL (?q=&category=&page=), spec S09.

export interface ListingState {
  q?: string;
  category?: string;
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

/** Normalises raw search params: trims the keyword, drops empty values, defaults page to 1. */
export function parseListingParams(raw: RawParams): ListingState {
  const q = first(raw.q)?.trim() || undefined;
  const category = first(raw.category)?.trim() || undefined;
  const page = Number(first(raw.page));
  return { q, category, page: Number.isInteger(page) && page >= 1 ? page : 1 };
}

/** Href of the listing with the given state; page 1 and empty values are left out. */
export function listingHref(state: Partial<ListingState>): string {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.category) params.set('category', state.category);
  if (state.page && state.page > 1) params.set('page', String(state.page));
  const query = params.toString();
  return query ? `/?${query}` : '/';
}
