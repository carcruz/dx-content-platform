import Link from 'next/link';
import type { CSSProperties } from 'react';
import type { Overview, OverviewBand } from '@/lib/overview';
import { categoryColour } from './CategoryArt';
import { GelCaption } from './GelCaption';
import { listingHref } from './listing-url';

/**
 * The home-page overview (spec S14, decision D37): the Research drawing from D35 at full
 * size. Each category is a lane of a gel, each item a band at the month it was published,
 * newest at the top, with a month ladder on the left. Bands and lane headings are real links;
 * the table under the chart lists the same items for anyone who prefers rows to a picture.
 * Everything here comes from what the API returned to this user (see lib/overview.ts).
 */

type Vars = CSSProperties & Record<`--${string}`, string | number>;

const GEL_ID = 'kh-gel';
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Row tops in band pitches: a row grows when one lane holds several bands in it. */
function rowTops(overview: Overview): { tops: number[]; height: number } {
  const size = overview.rows.map(() => 1);
  for (const lane of overview.lanes)
    for (const b of lane.bands) size[b.row] = Math.max(size[b.row]!, b.slots);
  const tops: number[] = [];
  let at = 0;
  for (const s of size) {
    tops.push(at);
    at += s;
  }
  return { tops, height: at };
}

function bandName(band: OverviewBand, period: string): string {
  const access = band.item.accessLevel === 'restricted' ? ', signed-in only' : '';
  return `${band.item.title}, ${band.item.category.name}, ${period}${access}`;
}

function summary(o: Overview, lanes: number): string {
  const first = o.rows.at(-1)!.long;
  const last = o.rows[0]!.long;
  const span = first === last ? `in ${last}` : `from ${first} to ${last}`;
  const items =
    o.restricted > 0
      ? `${plural(o.total, 'item')} you can read, ${o.restricted} of them for signed-in users only,`
      : plural(o.total, 'item');
  const newest = o.truncated ? ` Showing the newest ${o.total}.` : '';
  return `${items} in ${plural(lanes, 'category', 'categories')}, published ${span}.${newest}`;
}

export function GelOverview({ overview }: { overview: Overview }) {
  if (overview.total === 0) return null;
  const { tops, height } = rowTops(overview);
  const unit = overview.unit;

  return (
    <section className="kh-container kh-gel-section" aria-labelledby="overview-title">
      <div className="kh-gel-layout">
        <div className="kh-gel-intro">
          <h2 id="overview-title" className="kh-gel-intro__title">
            Everything published, {unit === 'month' ? 'month by month' : 'quarter by quarter'}
          </h2>
          <p className="kh-gel-intro__summary">
            {summary(overview, overview.lanes.filter((l) => l.bands.length > 0).length)}
          </p>
          <p className="kh-gel-intro__how">
            Each lane is a category and each band one item, placed at the {unit} it was published.
            Choose a band to read the item, or a lane name to see that category.
          </p>
          {overview.restricted > 0 && (
            <p className="kh-gel-intro__key">
              <span className="kh-gel-key kh-gel-key--restricted" aria-hidden="true" />
              Hatched bands are for signed-in users only.
            </p>
          )}
          <GelCaption gelId={GEL_ID} />
          <a className="vf-link kh-gel-intro__skip" href="#results">
            Skip the overview
          </a>
        </div>

        <div
          className="kh-gel"
          id={GEL_ID}
          style={{ '--height': height } as Vars}
          data-testid="gel"
        >
          <ol className="kh-gel__ladder" aria-hidden="true">
            {overview.rows.map((row, i) => (
              <li key={row.key} style={{ '--top': tops[i]! } as Vars}>
                {row.short}
              </li>
            ))}
          </ol>
          <ul className="kh-gel__lanes" aria-label="Lanes, one per category">
            {overview.lanes.map((lane, i) => (
              <li
                key={lane.category.id}
                className="kh-gel__lane"
                style={{ '--c': categoryColour(lane.category.name), '--i': i } as Vars}
              >
                <h3 className="kh-gel__lane-head">
                  <Link
                    className="kh-gel__lane-link"
                    href={listingHref({ category: lane.category.id })}
                  >
                    <span className="kh-gel__lane-name">{lane.category.name}</span>{' '}
                    <span className="kh-gel__count">
                      {lane.bands.length}{' '}
                      <span className="vf-u-sr-only">
                        {lane.bands.length === 1 ? 'item' : 'items'}
                      </span>
                    </span>
                  </Link>
                </h3>
                <div className="kh-gel__track">
                  <span className="kh-gel__well" aria-hidden="true" />
                  {lane.bands.length > 0 && (
                    <ul className="kh-gel__bands" aria-label={`${lane.category.name} items`}>
                      {lane.bands.map((band) => {
                        const period = overview.rows[band.row]!.long;
                        return (
                          <li
                            key={band.item.id}
                            style={{ '--top': tops[band.row]! + band.slot } as Vars}
                          >
                            <Link
                              className={`kh-gel__band${band.item.accessLevel === 'restricted' ? ' kh-gel__band--restricted' : ''}`}
                              href={`/knowledge/${band.item.id}`}
                              data-title={band.item.title}
                              data-meta={`${band.item.category.name}, ${period}${band.item.accessLevel === 'restricted' ? ', signed-in only' : ''}`}
                            >
                              <span className="vf-u-sr-only">{bandName(band, period)}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <details className="kh-gel-table">
        <summary>Show the overview as a table</summary>
        <div className="kh-gel-table__scroll">
          <table className="kh-gel-table__table">
            <caption className="vf-u-sr-only">Published items, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Published</th>
                <th scope="col">Title</th>
                <th scope="col">Category</th>
              </tr>
            </thead>
            <tbody>
              {overview.items.map((band) => (
                <tr key={band.item.id}>
                  <td>{overview.rows[band.row]!.long}</td>
                  <td>
                    <Link className="vf-link" href={`/knowledge/${band.item.id}`}>
                      {band.item.title}
                    </Link>
                    {band.item.accessLevel === 'restricted' && (
                      <span className="kh-gel-table__access"> (signed-in only)</span>
                    )}
                  </td>
                  <td>{band.item.category.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
