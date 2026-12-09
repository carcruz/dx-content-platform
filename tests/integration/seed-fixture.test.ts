import { describe, expect, it } from 'vitest';
import { seed, visibleTo } from '../support/seed.js';

// Guards the seed fixture itself (spec S04, "Seed fixture"). Other suites rely on
// these numbers, so a fixture edit that breaks them must fail here first.
describe('seed fixture contract', () => {
  const count = (pred: (i: (typeof seed.items)[number]) => boolean) =>
    seed.items.filter(pred).length;

  it('has 24 items with unique UUIDs, 4 per category', () => {
    expect(seed.items).toHaveLength(24);
    expect(new Set(seed.items.map((i) => i.uuid)).size).toBe(24);
    for (const { name } of seed.categories) {
      expect(
        count((i) => i.category === name),
        name,
      ).toBe(4);
    }
  });

  it('has the access/status distribution the access matrix expects', () => {
    expect(visibleTo('anonymous')).toHaveLength(12);
    expect(visibleTo('reader')).toHaveLength(18);
    expect(count((i) => i.status === 'draft' && i.accessLevel === 'public')).toBe(3);
    expect(count((i) => i.status === 'draft' && i.accessLevel === 'restricted')).toBe(3);
  });

  it('has deterministic search keywords', () => {
    const { keyword, noResultsKeyword, expected } = seed.searchFixtures;
    const matches = (i: (typeof seed.items)[number], k: string) =>
      `${i.title} ${i.summary}`.toLowerCase().includes(k);
    expect(visibleTo('anonymous').filter((i) => matches(i, keyword))).toHaveLength(
      expected.anonymous,
    );
    expect(visibleTo('reader').filter((i) => matches(i, keyword))).toHaveLength(expected.reader);
    expect(seed.items.filter((i) => matches(i, keyword))).toHaveLength(expected.editorAny);
    expect(seed.items.filter((i) => matches(i, noResultsKeyword))).toHaveLength(0);
  });

  it('covers images, PDFs (some restricted) and several content owners', () => {
    expect(count((i) => i.featuredImage !== null)).toBeGreaterThanOrEqual(8);
    expect(count((i) => i.supportingDocument !== null)).toBeGreaterThanOrEqual(4);
    expect(
      count((i) => i.supportingDocument !== null && i.accessLevel === 'restricted'),
    ).toBeGreaterThanOrEqual(2);
    expect(new Set(seed.items.map((i) => i.contentOwner)).size).toBeGreaterThanOrEqual(3);
  });
});
