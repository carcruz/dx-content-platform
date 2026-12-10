import { describe, expect, it } from 'vitest';
import { seed, visibleTo } from '../support/seed.js';

// Guards the seed fixture itself (spec S04, "Seed fixture"). Other suites rely on
// these numbers, so a fixture edit that breaks them must fail here first.
describe('seed fixture contract', () => {
  const count = (pred: (i: (typeof seed.items)[number]) => boolean) =>
    seed.items.filter(pred).length;

  it('has 72 items with unique UUIDs, 12 per category', () => {
    expect(seed.items).toHaveLength(72);
    expect(new Set(seed.items.map((i) => i.uuid)).size).toBe(72);
    for (const { name } of seed.categories) {
      expect(
        count((i) => i.category === name),
        name,
      ).toBe(12);
    }
  });

  it('has the access/status distribution the access matrix expects', () => {
    expect(visibleTo('anonymous')).toHaveLength(36);
    expect(visibleTo('reader')).toHaveLength(54);
    expect(count((i) => i.status === 'draft' && i.accessLevel === 'public')).toBe(9);
    expect(count((i) => i.status === 'draft' && i.accessLevel === 'restricted')).toBe(9);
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
