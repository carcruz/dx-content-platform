import { describe, expect, it } from 'vitest';
import { dashboardHref, dashboardQuery, parseDashboardParams } from './dashboard-filters';

describe('editor dashboard filters', () => {
  it('defaults to every item, page 1', () => {
    expect(parseDashboardParams({})).toEqual({ show: 'all', q: undefined, page: 1 });
  });

  it('reads show, q and page, and ignores unknown values', () => {
    expect(parseDashboardParams({ show: 'draft', q: ' genome ', page: '2' })).toEqual({
      show: 'draft',
      q: 'genome',
      page: 2,
    });
    expect(parseDashboardParams({ show: 'secret', page: '-3' })).toMatchObject({
      show: 'all',
      page: 1,
    });
  });

  it('explains a keyword that is too short instead of sending it', () => {
    const state = parseDashboardParams({ q: 'a' });
    expect(state.q).toBeUndefined();
    expect(state.qError).toMatch(/at least 2 characters/);
  });

  it('maps each filter to the API query, drafts included, newest change first', () => {
    expect(dashboardQuery('all')).toMatchObject({ status: 'any', sort: '-updatedAt' });
    expect(dashboardQuery('draft', 'x')).toMatchObject({ status: 'draft', q: 'x' });
    expect(dashboardQuery('published')).toMatchObject({ status: 'published' });
    expect(dashboardQuery('restricted')).toMatchObject({
      status: 'any',
      accessLevel: 'restricted',
    });
  });

  it('builds short URLs that keep the search', () => {
    expect(dashboardHref({})).toBe('/editor');
    expect(dashboardHref({ show: 'all', page: 1 })).toBe('/editor');
    expect(dashboardHref({ show: 'draft', q: 'a b', page: 2 })).toBe(
      '/editor?show=draft&q=a+b&page=2',
    );
  });
});
