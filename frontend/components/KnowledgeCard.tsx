import Link from 'next/link';
import type { KnowledgeSummary } from '@/lib/api/types';
import { FormattedDate } from './FormattedDate';
import { StatusBadges } from './StatusBadges';

/** One listing result (AC-S09-01): image, category, title, summary, owner, published date. */
export function KnowledgeCard({ item }: { item: KnowledgeSummary }) {
  const href = `/knowledge/${item.id}`;
  return (
    <article className="vf-card vf-card--brand vf-card--bordered kh-card">
      {item.featuredImage ? (
        // Images come from the CMS public URL; the Next image optimiser is not used (keeps the
        // runtime image small and avoids proxying CMS files), so a plain <img> with dimensions.
        // Decorative here: the linked title says what the card is, and repeating the alt text
        // would make every card read twice. The detail page uses the CMS alt text.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.featuredImage.url}
          alt=""
          width={item.featuredImage.width}
          height={item.featuredImage.height}
          loading="lazy"
          className="vf-card__image kh-card__image"
        />
      ) : (
        <div
          className="kh-card__placeholder"
          data-category={item.category.name}
          aria-hidden="true"
        />
      )}
      <div className="vf-card__content | vf-stack vf-stack--400">
        <p className="kh-card__eyebrow">
          <span className="kh-card__category">{item.category.name}</span>
          <StatusBadges item={item} />
        </p>
        <h3 className="vf-card__heading">
          <Link className="vf-card__link" href={href}>
            {item.title}
          </Link>
        </h3>
        <p className="vf-card__text kh-card__summary">{item.summary}</p>
        <p className="kh-card__meta">
          <span className="kh-card__owner">
            <span className="vf-u-sr-only">Content owner: </span>
            {item.contentOwner}
          </span>
          <span aria-hidden="true"> · </span>
          <span>
            <span className="vf-u-sr-only">Published </span>
            <FormattedDate value={item.publishedAt} />
          </span>
        </p>
      </div>
    </article>
  );
}
