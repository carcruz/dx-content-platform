import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { BackToResults } from '@/components/BackToResults';
import { EditorBar } from '@/components/EditorBar';
import { FormattedDate } from '@/components/FormattedDate';
import { listingHref } from '@/components/listing-url';
import { parseSaveOutcome } from '@/components/save-outcome';
import { SaveNotice } from '@/components/SaveNotice';
import { SignInPrompt } from '@/components/SignInPrompt';
import { StatusBadges } from '@/components/StatusBadges';
import { ApiError } from '@/lib/api/errors';
import type { KnowledgeDetail } from '@/lib/api/types';
import { currentAuth, currentUser, getKnowledge, listKnowledge } from '@/lib/content';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Loads the item once per request (shared by the page and its metadata).
 * 401 → sign-in prompt (restricted, anonymous). 400/404 → the 404 page. Anything else
 * (e.g. 503 upstream_unavailable) propagates to the error page.
 */
const load = cache(async (id: string): Promise<KnowledgeDetail | 'sign-in'> => {
  try {
    return await getKnowledge(id, await currentAuth());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return 'sign-in';
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const item = await load((await params).id);
  return item === 'sign-in'
    ? { title: 'Sign in to view this content', robots: { index: false } }
    : { title: item.title, description: item.summary };
}

const formatSize = (bytes: number): string =>
  bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export default async function KnowledgePage({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const item = await load(id);
  if (item === 'sign-in') return <SignInPrompt next={`/knowledge/${id}`} />;
  const saved = parseSaveOutcome((await searchParams).saved);
  const canEdit = (await currentUser())?.roles.includes('editor') ?? false;
  // Up to three other published items in the same category, as this person may see them.
  const related = (
    await listKnowledge({ category: item.category.id, pageSize: 4 }, await currentAuth()).catch(
      () => null,
    )
  )?.data
    .filter((other) => other.id !== item.id)
    .slice(0, 3);

  return (
    <article className="kh-container kh-detail" aria-labelledby="item-title">
      {/* After a save from the editor form (S10): what happened and where to go next. */}
      {saved && canEdit && <SaveNotice outcome={saved} item={item} />}
      {/* The save notice already says who can see the item, so the bar waits until next time. */}
      {canEdit && !saved && <EditorBar item={item} />}
      <nav className="vf-breadcrumbs kh-breadcrumbs" aria-label="Breadcrumb">
        <ul className="vf-breadcrumbs__list kh-breadcrumbs__list">
          <li className="vf-breadcrumbs__item">
            <Link href="/" className="vf-breadcrumbs__link">
              Knowledge Hub
            </Link>
          </li>
          <li className="vf-breadcrumbs__item">
            <Link
              href={listingHref({ category: item.category.id })}
              className="vf-breadcrumbs__link"
            >
              {item.category.name}
            </Link>
          </li>
          <li className="vf-breadcrumbs__item" aria-current="page">
            {item.title}
          </li>
        </ul>
      </nav>

      <header className="kh-detail__header">
        <p className="kh-detail__eyebrow">
          <span className="kh-card__category">{item.category.name}</span>
          <StatusBadges item={item} />
        </p>
        <h1 id="item-title" className="vf-text vf-text-heading--1 kh-detail__title">
          {item.title}
        </h1>
        <p className="vf-text-body vf-text-body--2 kh-detail__summary">{item.summary}</p>
        <dl className="kh-detail__meta">
          <div>
            <dt>Content owner</dt>
            <dd>{item.contentOwner}</dd>
          </div>
          <div>
            {/* A draft is not published yet: its date is when it is meant to go out. */}
            <dt>{item.status === 'draft' ? 'Publish date' : 'Published'}</dt>
            <dd>
              <FormattedDate value={item.publishedAt} />
            </dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>
              <FormattedDate value={item.updatedAt} />
            </dd>
          </div>
        </dl>
      </header>

      {item.featuredImage && (
        <figure className="kh-detail__figure">
          {/* CMS public image, served as-is (see KnowledgeCard). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.featuredImage.url}
            alt={item.featuredImage.alt}
            width={item.featuredImage.width}
            height={item.featuredImage.height}
            className="kh-detail__image"
          />
        </figure>
      )}

      <div className="kh-detail__layout">
        {/* Body HTML is sanitised by the content API against an allowlist (S07, AC-S07-12). */}
        <div
          className="vf-content kh-detail__body"
          dangerouslySetInnerHTML={{ __html: item.body }}
        />

        <aside className="kh-detail__aside" aria-label="About this item">
          {item.supportingDocument && (
            <section className="kh-panel" aria-labelledby="doc-title">
              <h2 id="doc-title" className="kh-panel__title">
                Supporting document
              </h2>
              <a className="kh-download" href={item.supportingDocument.url} download>
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V9h5.5M12 11v7m-3-3 3 3 3-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>
                  <span className="kh-download__name">
                    Download {item.supportingDocument.filename}
                  </span>
                  <span className="kh-download__size">
                    PDF, {formatSize(item.supportingDocument.sizeBytes)}
                  </span>
                </span>
              </a>
            </section>
          )}
          {item.tags.length > 0 && (
            <section className="kh-panel" aria-labelledby="tags-title">
              <h2 id="tags-title" className="kh-panel__title">
                Tags
              </h2>
              <ul className="kh-tags">
                {item.tags.map((tag) => (
                  <li key={tag.id} className="vf-badge vf-badge--primary kh-tag">
                    {tag.name}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {related && related.length > 0 && (
        <section className="kh-related" aria-labelledby="related-title">
          <h2 id="related-title" className="kh-related__title">
            More in {item.category.name}
          </h2>
          <ul className="kh-related__list">
            {related.map((other) => (
              <li key={other.id}>
                <Link className="vf-link kh-related__link" href={`/knowledge/${other.id}`}>
                  {other.title}
                </Link>
                <span className="kh-related__date">
                  <FormattedDate value={other.publishedAt} />
                </span>
              </li>
            ))}
          </ul>
          <p className="kh-related__all">
            <Link className="vf-link" href={listingHref({ category: item.category.id })}>
              All {item.category.name.toLowerCase()} content
            </Link>
          </p>
        </section>
      )}

      <p className="kh-detail__back">
        <BackToResults />
      </p>
    </article>
  );
}
