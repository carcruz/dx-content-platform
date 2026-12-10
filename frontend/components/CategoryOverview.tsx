import Link from 'next/link';
import type { CSSProperties } from 'react';
import { OVERVIEW_MAX_ITEMS, type CategoryStat, type Overview } from '@/lib/overview';
import { categoryColour } from './CategoryArt';
import { FormattedDate, formatDate } from './FormattedDate';
import { listingHref } from './listing-url';

/**
 * The home-page overview (spec S16, decision D40): one table row per category with its
 * count, its activity over the last 12 months and its newest item. The bars are drawn in
 * the cells and hidden from assistive technology; each cell says the same thing in text.
 * Everything here comes from what the API returned to this user (see lib/overview.ts).
 */

type Vars = CSSProperties & Record<`--${string}`, string | number>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function summary(o: Overview): string {
  const items =
    o.restricted > 0
      ? `${plural(o.total, 'item')} you can read, ${o.restricted} of them for signed-in users only,`
      : plural(o.total, 'item');
  const newest = o.newest
    ? ` The newest was published on ${formatDate(o.newest.publishedAt)}; ${o.lastThirtyDays} in the last 30 days.`
    : '';
  const capped = o.monthsComplete
    ? ''
    : ` Monthly figures cover the newest ${OVERVIEW_MAX_ITEMS} items.`;
  return `${items} in ${plural(o.categories.length, 'category', 'categories')}.${newest}${capped}`;
}

function range(o: Overview): string {
  const first = o.months[0]!.long;
  const last = o.months.at(-1)!.long;
  const [firstMonth, firstYear] = first.split(' ');
  return firstYear === last.split(' ')[1] ? `${firstMonth} to ${last}` : `${first} to ${last}`;
}

/** The monthly bars in words: every month that had items. */
function monthsInWords(o: Overview, stat: CategoryStat): string {
  const parts = stat.months.flatMap((count, i) =>
    count > 0 ? [`${count} in ${o.months[i]!.long}`] : [],
  );
  return parts.length ? `${parts.join(', ')}.` : 'None in the last 12 months.';
}

function Row({ o, stat }: { o: Overview; stat: CategoryStat }) {
  const { category, total, restricted, newest } = stat;
  return (
    <tr style={{ '--c': categoryColour(category.name) } as Vars}>
      <th scope="row">
        <Link className="kh-overview__category" href={listingHref({ category: category.id })}>
          {category.name}
        </Link>
      </th>
      <td className="kh-overview__items">
        <span className="kh-overview__count">{total}</span>
        <span
          className="kh-overview__bar"
          aria-hidden="true"
          style={{ '--share': o.maxCount ? total / o.maxCount : 0 } as Vars}
        >
          {total - restricted > 0 && (
            <span className="kh-overview__bar-part" style={{ flexGrow: total - restricted }} />
          )}
          {restricted > 0 && (
            <span
              className="kh-overview__bar-part kh-overview__bar-part--restricted"
              style={{ flexGrow: restricted }}
            />
          )}
        </span>
        {restricted > 0 && <span className="kh-overview__note">{restricted} signed-in only</span>}
      </td>
      <td className="kh-overview__activity">
        <span className="kh-overview__strip" aria-hidden="true">
          {stat.months.map((count, i) => (
            <span
              key={o.months[i]!.key}
              className={`kh-overview__month${count === 0 ? ' kh-overview__month--empty' : ''}`}
              style={{ '--h': o.maxMonth ? count / o.maxMonth : 0 } as Vars}
            />
          ))}
        </span>
        <span className="kh-overview__note">{stat.inWindow} in 12 months</span>
        <span className="vf-u-sr-only"> {monthsInWords(o, stat)}</span>
      </td>
      <td className="kh-overview__newest">
        {newest ? (
          <>
            <Link className="vf-link" href={`/knowledge/${newest.id}`}>
              {newest.title}
            </Link>
            {newest.accessLevel === 'restricted' && (
              <span className="kh-overview__access"> (signed-in only)</span>
            )}
            <FormattedDate className="kh-overview__date" value={newest.publishedAt} />
          </>
        ) : (
          <span className="kh-overview__none">Nothing yet</span>
        )}
      </td>
    </tr>
  );
}

export function CategoryOverview({ overview: o }: { overview: Overview }) {
  if (o.total === 0) return null;
  return (
    <section className="kh-container kh-overview" aria-labelledby="overview-title">
      <h2 id="overview-title" className="kh-overview__title">
        What you can read here
      </h2>
      <p className="kh-overview__summary">{summary(o)}</p>
      {o.restricted > 0 && (
        <p className="kh-overview__key">
          <span className="kh-overview__swatch" aria-hidden="true" />
          Hatched bars are items for signed-in users only.
        </p>
      )}
      <div className="kh-overview__scroll">
        <table className="kh-overview__table">
          <caption className="vf-u-sr-only">Published items by category</caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Items</th>
              <th scope="col" className="kh-overview__activity">
                Last 12 months <span className="kh-overview__range">{range(o)}</span>
              </th>
              <th scope="col">Newest</th>
            </tr>
          </thead>
          <tbody>
            {o.categories.map((stat) => (
              <Row key={stat.category.id} o={o} stat={stat} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
