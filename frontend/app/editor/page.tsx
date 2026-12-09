import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { FormattedDate } from '@/components/FormattedDate';
import { listKnowledge } from '@/lib/content';
import { requireEditorPage } from '@/lib/editor-guard';

export const metadata: Metadata = { title: 'Manage content', robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const PAGE_SIZE = 25;

/** Editor dashboard (S10 stretch): every item, drafts included, most recently updated first. */
export default async function EditorDashboard({ searchParams }: Props) {
  await connection();
  const auth = await requireEditorPage('/editor');
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw > 0 ? raw : 1;
  const list = await listKnowledge(
    { status: 'any', sort: '-updatedAt', page, pageSize: PAGE_SIZE },
    auth,
  );
  return (
    <div className="kh-container kh-dashboard">
      <div className="kh-dashboard__bar">
        <h1 className="vf-text vf-text-heading--1">Manage content</h1>
        <Link className="vf-button vf-button--primary" href="/editor/new">
          New content
        </Link>
      </div>
      <p className="vf-text-body vf-text-body--2">
        {list.meta.total} items, drafts included. Page {list.meta.page} of{' '}
        {Math.max(list.meta.totalPages, 1)}.
      </p>
      <div className="kh-table-wrap">
        <table className="kh-table">
          <caption className="vf-u-sr-only">
            All Knowledge Content, most recently updated first
          </caption>
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Status</th>
              <th scope="col">Access</th>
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
                <td>{item.status === 'draft' ? 'Draft' : 'Published'}</td>
                <td>{item.accessLevel === 'restricted' ? 'Restricted' : 'Public'}</td>
                <td>{item.category.name}</td>
                <td>
                  <FormattedDate value={item.updatedAt} />
                </td>
                <td>
                  <Link className="vf-link" href={`/editor/${item.id}/edit`}>
                    Edit<span className="vf-u-sr-only"> {item.title}</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav className="kh-dashboard__pages" aria-label="Pagination">
        {list.links.prev && (
          <Link className="vf-link" href={`/editor?page=${page - 1}`}>
            Previous page
          </Link>
        )}
        {list.links.next && (
          <Link className="vf-link" href={`/editor?page=${page + 1}`}>
            Next page
          </Link>
        )}
      </nav>
    </div>
  );
}
