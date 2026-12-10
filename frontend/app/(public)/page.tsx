import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { RememberListing } from '@/components/BackToResults';
import { EmptyState } from '@/components/EmptyState';
import { CategoryOverview } from '@/components/CategoryOverview';
import { KnowledgeCard } from '@/components/KnowledgeCard';
import { listingHref, parseListingParams } from '@/components/listing-url';
import { Pagination } from '@/components/Pagination';
import { ResultCount } from '@/components/ResultCount';
import { SearchForm } from '@/components/SearchForm';
import { WelcomeTips } from '@/components/WelcomeTips';
import { ApiError } from '@/lib/api/errors';
import type { KnowledgeList } from '@/lib/api/types';
import { currentAuth, currentUser, listCategories, listKnowledge } from '@/lib/content';
import { loadOverview, type Overview } from '@/lib/overview';

export const metadata: Metadata = { title: { absolute: 'Knowledge Hub' } };

// 9 fills a three-column grid with no orphan card on a full page.
const PAGE_SIZE = 9;

/** Plain-language text for a rejected query (400/422 from the API). */
function queryProblem(error: ApiError): string {
  const fields = new Set(error.details?.map((d) => d.field));
  if (fields.has('q')) return 'Enter a keyword of at least 2 characters (and at most 100).';
  if (fields.has('category')) return 'That category does not exist. Choose one from the list.';
  return 'Some search options were not valid, so no results are shown.';
}

export default async function ListingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const state = parseListingParams(await searchParams);
  const auth = await currentAuth();
  const user = await currentUser();
  // Editors get their tips on the dashboard, where their work starts.
  const tipsRole = !user ? 'visitor' : user.roles.includes('editor') ? null : 'reader';

  // The overview (S16) is for arriving visitors: only on the unfiltered first page.
  const showOverview = !state.q && !state.category && state.page === 1;
  const categoriesPromise = listCategories();
  const [categories, result, overview] = await Promise.all([
    categoriesPromise,
    listKnowledge(
      { q: state.q, category: state.category, page: state.page, pageSize: PAGE_SIZE },
      auth,
    ).then(
      (list): KnowledgeList | ApiError => list,
      (error: unknown) => {
        // Invalid input is the user's to fix: show it inline. Anything else is an outage.
        if (error instanceof ApiError && (error.status === 400 || error.status === 422))
          return error;
        throw error;
      },
    ),
    showOverview
      ? categoriesPromise.then((cats) => loadOverview(auth, cats))
      : Promise.resolve<Overview | null>(null),
  ]);

  const categoryName = categories.find((c) => c.id === state.category)?.name;
  const filtered = Boolean(state.q || state.category);

  return (
    <>
      <RememberListing href={listingHref(state)} />
      {tipsRole && <WelcomeTips role={tipsRole} next={listingHref(state)} />}
      <section className="kh-intro" aria-labelledby="page-title">
        <div className="kh-container">
          <h1 id="page-title" className="vf-text vf-text-heading--1 kh-intro__title">
            Find research news, guidance and reports
          </h1>
          <p className="vf-text-body vf-text-body--2 kh-intro__lead">
            Search published knowledge content from teams across the organisation, or browse by
            category.
          </p>
          <SearchForm q={state.q} category={state.category} categories={categories} />
          {/* One-click category browsing; keeps the keyword, like the select does. */}
          <nav className="kh-quick-cats" aria-label="Categories">
            <ul className="kh-quick-cats__list">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link
                    className="kh-quick-cats__link"
                    href={listingHref({ q: state.q, category: c.id })}
                    aria-current={c.id === state.category ? 'page' : undefined}
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>

      {overview && <CategoryOverview overview={overview} />}

      <section id="results" className="kh-container kh-results" aria-labelledby="results-title">
        <h2 id="results-title" className="vf-u-sr-only">
          Results
        </h2>
        {result instanceof ApiError ? (
          <>
            <ResultCount
              total={0}
              q={state.q}
              categoryName={categoryName}
              page={1}
              totalPages={0}
            />
            <div className="kh-alert" role="alert">
              <p>{queryProblem(result)}</p>
            </div>
          </>
        ) : (
          <>
            <div className="kh-results__bar">
              <ResultCount
                total={result.meta.total}
                q={state.q}
                categoryName={categoryName}
                page={result.meta.page}
                totalPages={result.meta.totalPages}
              />
              {filtered && (
                <Link className="vf-link kh-results__clear" href="/">
                  Clear search and filters
                </Link>
              )}
            </div>
            {result.meta.total === 0 ? (
              <EmptyState q={state.q} category={state.category} />
            ) : result.data.length === 0 ? (
              <div className="kh-empty">
                <h2 className="kh-empty__heading">This page is past the end of the results</h2>
                <p>
                  <Link className="vf-link" href={listingHref({ ...state, page: 1 })}>
                    Go to the first page
                  </Link>
                </p>
              </div>
            ) : (
              <ul className="kh-card-grid" aria-label="Knowledge content">
                {result.data.map((item) => (
                  <li key={item.id}>
                    <KnowledgeCard item={item} />
                  </li>
                ))}
              </ul>
            )}
            <Pagination state={state} totalPages={result.meta.totalPages} />
          </>
        )}
      </section>
    </>
  );
}
