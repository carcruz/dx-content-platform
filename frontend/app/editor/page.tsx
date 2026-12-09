import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import {
  dashboardHref,
  dashboardQuery,
  parseDashboardParams,
  SHOW_LABELS,
  type Show,
} from '@/components/dashboard-filters';
import { FormattedDate } from '@/components/FormattedDate';
import { WelcomeTips } from '@/components/WelcomeTips';
import type { KnowledgeSummary } from '@/lib/api/types';
import { listKnowledge } from '@/lib/content';
import { requireEditorPage } from '@/lib/editor-guard';

export const metadata: Metadata = { title: 'Manage content', robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const PAGE_SIZE = 25;
const SHOWS = Object.keys(SHOW_LABELS) as Show[];

/** Who can open the item, in the words the rest of the interface uses. */
const whoCanSee = (item: KnowledgeSummary) =>
  item.status === 'draft'
    ? 'Editors only'
    : item.accessLevel === 'restricted'
      ? 'Signed-in only'
      : 'Everyone';

/**
 * Editor dashboard (S10 stretch): every item, drafts included, most recently updated
 * first. The counts double as filters and, like the search, live in the URL, so the page
 * works without JavaScript. The API applies the editor's access on every call.
 */
export default async function EditorDashboard({ searchParams }: Props) {
  await connection();
  const auth = await requireEditorPage('/editor');
  const state = parseDashboardParams(await searchParams);

  // One small request per filter for its count (pageSize 1), plus the page itself.
  const [list, ...counts] = await Promise.all([
    listKnowledge(
      { ...dashboardQuery(state.show, state.q), page: state.page, pageSize: PAGE_SIZE },
      auth,
    ),
    ...SHOWS.map((show) => listKnowledge({ ...dashboardQuery(show, state.q), pageSize: 1 }, auth)),
  ]);
  const total = (show: Show) => counts[SHOWS.indexOf(show)]!.meta.total;
  const label = SHOW_LABELS[state.show].toLowerCase();

  return (
    <>
      <WelcomeTips role="editor" next={dashboardHref(state)} />
      <div className="kh-container kh-dashboard">
        <div className="kh-dashboard__bar">
          <h1 className="vf-text vf-text-heading--1">Manage content</h1>
          <Link className="vf-button vf-button--primary" href="/editor/new">
            New content
          </Link>
        </div>

        <nav className="kh-filters" aria-label="Filter by status">
          <ul className="kh-filters__list">
            {SHOWS.map((show) => (
              <li key={show}>
                <Link
                  className="kh-filters__link"
                  href={dashboardHref({ show, q: state.q })}
                  aria-current={show === state.show ? 'page' : undefined}
                >
                  {SHOW_LABELS[show]} <span className="kh-filters__count">{total(show)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <form className="vf-form kh-dashboard__search" role="search" action="/editor">
          {state.show !== 'all' && <input type="hidden" name="show" value={state.show} />}
          <div className="vf-form__item">
            <label className="vf-form__label" htmlFor="dashboard-q">
              Search titles and summaries
            </label>
            <input
              className="vf-form__input"
              id="dashboard-q"
              name="q"
              type="search"
              defaultValue={state.q}
              aria-describedby={state.qError ? 'dashboard-q-error' : undefined}
              aria-invalid={state.qError ? true : undefined}
            />
          </div>
          <button className="vf-button vf-button--secondary" type="submit">
            Search
          </button>
          {state.qError && (
            <p id="dashboard-q-error" className="kh-field-error" role="alert">
              {state.qError}
            </p>
          )}
        </form>

        <p className="kh-dashboard__count" id="dashboard-count">
          {list.meta.total === 1 ? '1 item' : `${list.meta.total} items`}
          {state.show !== 'all' && <> ({label})</>}
          {state.q && <> matching “{state.q}”</>}
          {list.meta.totalPages > 1 && (
            <>
              . Page {list.meta.page} of {list.meta.totalPages}
            </>
          )}
          .
        </p>

        {list.data.length === 0 ? (
          <div className="kh-empty">
            <h2 className="kh-empty__heading">
              {state.q ? <>Nothing matches “{state.q}”</> : <>No {label} yet</>}
            </h2>
            <p className="kh-empty__actions">
              {state.q && (
                <Link
                  className="vf-button vf-button--secondary vf-button--sm"
                  href={dashboardHref({ show: state.show })}
                >
                  Clear search
                </Link>
              )}
              <Link className="vf-button vf-button--tertiary vf-button--sm" href="/editor/new">
                Create content
              </Link>
            </p>
          </div>
        ) : (
          <div className="kh-table-wrap">
            <table className="kh-table kh-table--stack" aria-describedby="dashboard-count">
              <caption className="vf-u-sr-only">
                Knowledge Content, most recently updated first
              </caption>
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col">Status</th>
                  <th scope="col">Who can see it</th>
                  <th scope="col">Category</th>
                  <th scope="col">Last updated</th>
                  <th scope="col">
                    <span className="vf-u-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      <Link className="vf-link" href={`/knowledge/${item.id}`}>
                        {item.title}
                      </Link>
                    </th>
                    <td data-label="Status">
                      <span className={`kh-status-badge kh-status-badge--${item.status}`}>
                        {item.status === 'draft' ? 'Draft' : 'Published'}
                      </span>
                    </td>
                    <td data-label="Who can see it">{whoCanSee(item)}</td>
                    <td data-label="Category">{item.category.name}</td>
                    <td data-label="Last updated">
                      <FormattedDate value={item.updatedAt} />
                    </td>
                    <td>
                      <Link className="vf-link kh-table__action" href={`/editor/${item.id}/edit`}>
                        Edit<span className="vf-u-sr-only"> {item.title}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(list.links.prev || list.links.next) && (
          <nav className="kh-dashboard__pages" aria-label="Pagination">
            {list.links.prev && (
              <Link className="vf-link" href={dashboardHref({ ...state, page: state.page - 1 })}>
                Previous page
              </Link>
            )}
            {list.links.next && (
              <Link className="vf-link" href={dashboardHref({ ...state, page: state.page + 1 })}>
                Next page
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
