// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import categories from './__fixtures__/categories.json';
import forbidden from './__fixtures__/error-403.json';
import forbiddenRestricted from './__fixtures__/error-403-restricted.json';
import notFoundDoc from './__fixtures__/error-404.json';
import collection from './__fixtures__/node-collection.json';
import detail from './__fixtures__/node-detail.json';
import { mockCms, on } from './__fixtures__/mock-cms';
import { runWithContext } from './context';
import { ApiError } from './errors';
import { getKnowledge, listCategories, listKnowledge } from './knowledge';
import type { Auth } from './types';

const anonymous: Auth = { kind: 'anonymous' };
const reader: Auth = { kind: 'bearer', token: 'reader-token', roles: ['authenticated', 'reader'] };
const editor: Auth = { kind: 'bearer', token: 'editor-token', roles: ['authenticated', 'editor'] };
const RESEARCH = '8f9b0b1b-b5ea-5ce1-a197-367cdb8378d7';
const NODES = '/jsonapi/node/knowledge_content';

const rejection = async (p: Promise<unknown>): Promise<ApiError> => {
  try {
    await p;
  } catch (err) {
    if (err instanceof ApiError) return err;
    throw err;
  }
  throw new Error('expected an ApiError');
};

beforeEach(() => {
  vi.stubEnv('CMS_INTERNAL_URL', 'http://cms:8080');
  vi.stubEnv('CMS_PUBLIC_URL', 'http://localhost:8080');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('listKnowledge', () => {
  it('[AC-S07-01] asks Drupal for published items only, 10 per page, newest first', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    const result = await listKnowledge({}, anonymous);
    const p = calls[0]!.url.searchParams;
    expect(p.get('filter[status]')).toBe('1');
    expect(p.get('page[limit]')).toBe('10');
    expect(p.get('page[offset]')).toBe('0');
    expect(p.get('sort')).toBe('-field_published_date,-drupal_internal__nid');
    expect(p.get('include')).toBe('field_category,field_featured_image');
    expect(result.meta).toEqual({ total: 12, page: 1, pageSize: 10, totalPages: 2 });
    expect(result.data).toHaveLength(2);
    expect(result.links).toEqual({
      self: '/api/v1/knowledge',
      next: '/api/v1/knowledge?page=2',
      prev: null,
    });
  });

  it('forwards no Authorization for anonymous and the bearer token as-is otherwise', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    await listKnowledge({}, anonymous);
    await listKnowledge({}, reader);
    expect(calls[0]!.headers.get('authorization')).toBeNull();
    expect(calls[1]!.headers.get('authorization')).toBe('Bearer reader-token');
  });

  it('[AC-S07-11] forwards the X-Request-Id of the current request to Drupal', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    await runWithContext({ requestId: 'req-123' }, () => listKnowledge({}, anonymous));
    expect(calls[0]!.headers.get('x-request-id')).toBe('req-123');
  });

  it('[AC-S07-02] searches title OR summary with CONTAINS', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    await listKnowledge({ q: 'genome' }, anonymous);
    const p = calls[0]!.url.searchParams;
    expect(p.get('filter[kw][group][conjunction]')).toBe('OR');
    expect(p.get('filter[kw_title][condition][path]')).toBe('title');
    expect(p.get('filter[kw_summary][condition][path]')).toBe('field_summary.value');
    for (const f of ['kw_title', 'kw_summary']) {
      expect(p.get(`filter[${f}][condition][operator]`)).toBe('CONTAINS');
      expect(p.get(`filter[${f}][condition][value]`)).toBe('genome');
      expect(p.get(`filter[${f}][condition][memberOf]`)).toBe('kw');
    }
  });

  it('[AC-S07-03] filters by category, and checks the category exists', async () => {
    const { calls } = mockCms(
      on(NODES, { body: collection }),
      on(`/jsonapi/taxonomy_term/category/${RESEARCH}`, { body: { data: categories.data[0] } }),
    );
    await listKnowledge({ category: RESEARCH }, anonymous);
    const list = calls.find((c) => c.url.pathname === NODES)!;
    expect(list.url.searchParams.get('filter[field_category.id]')).toBe(RESEARCH);
    expect(calls.some((c) => c.url.pathname.endsWith(RESEARCH))).toBe(true);
  });

  it('[AC-S07-03] an unknown category is 422 validation_failed', async () => {
    mockCms(
      on(NODES, { body: collection }),
      on('/jsonapi/taxonomy_term/category/', { status: 404, body: notFoundDoc }),
    );
    const err = await rejection(listKnowledge({ category: RESEARCH }, anonymous));
    expect([err.status, err.code]).toEqual([422, 'validation_failed']);
    expect(err.details).toEqual([{ field: 'category', message: 'No category with this id' }]);
  });

  it('[AC-S07-04] page=2&pageSize=5 asks for offset 5 and links both ways', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    const result = await listKnowledge({ page: 2, pageSize: 5 }, anonymous);
    expect(calls[0]!.url.searchParams.get('page[offset]')).toBe('5');
    expect(calls[0]!.url.searchParams.get('page[limit]')).toBe('5');
    expect(result.meta).toEqual({ total: 12, page: 2, pageSize: 5, totalPages: 3 });
    expect(result.links.next).toBe('/api/v1/knowledge?page=3&pageSize=5');
    expect(result.links.prev).toBe('/api/v1/knowledge?pageSize=5');
  });

  it('[AC-S07-04] a page beyond the last is 200 with empty data', async () => {
    mockCms(
      on(NODES, (url) =>
        url.searchParams.get('page[offset]') === '9980'
          ? { body: { data: [], links: {} } }
          : { body: { data: collection.data, links: {} } },
      ),
    );
    const result = await listKnowledge({ page: 999 }, anonymous);
    expect(result.data).toEqual([]);
    expect(result.meta).toMatchObject({ total: 2, page: 999, totalPages: 1 });
    expect(result.links.next).toBeNull();
    expect(result.links.prev).toBe('/api/v1/knowledge');
  });

  it('derives the total from the last page when Drupal sends no count', async () => {
    const { calls } = mockCms(
      on(NODES, { body: { data: collection.data, included: collection.included, links: {} } }),
    );
    const result = await listKnowledge({ page: 2, pageSize: 5 }, anonymous);
    expect(result.meta.total).toBe(7);
    expect(calls).toHaveLength(1);
  });

  it('counts with an id-only walk when the count is unknown and more pages exist', async () => {
    const next = { next: { href: 'http://cms:8080/next' } };
    const { calls } = mockCms(
      on(NODES, (url) => {
        const idsOnly =
          url.searchParams.get('fields[node--knowledge_content]') === 'drupal_internal__nid';
        if (!idsOnly)
          return { body: { data: collection.data, included: collection.included, links: next } };
        const offset = Number(url.searchParams.get('page[offset]'));
        const ids = Array.from({ length: offset === 0 ? 50 : 3 }, (_, i) => ({
          type: 'node--knowledge_content',
          id: `n${i}`,
        }));
        return { body: { data: ids, links: offset === 0 ? next : {} } };
      }),
    );
    const result = await listKnowledge({ pageSize: 2 }, anonymous);
    expect(result.meta.total).toBe(53);
    expect(calls).toHaveLength(3);
  });

  it('[AC-S07-13] maps each sort value to a stable Drupal sort', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    const expected = {
      '-publishedAt': '-field_published_date,-drupal_internal__nid',
      publishedAt: 'field_published_date,drupal_internal__nid',
      title: 'title,drupal_internal__nid',
      '-title': '-title,-drupal_internal__nid',
      '-updatedAt': '-changed,-drupal_internal__nid',
    } as const;
    for (const sort of Object.keys(expected) as (keyof typeof expected)[]) {
      await listKnowledge({ sort }, anonymous);
      expect(calls.at(-1)!.url.searchParams.get('sort')).toBe(expected[sort]);
    }
  });

  it('filters by access level and tag', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    const tag = 'c3a9e4f2-8d1b-4c6a-b5e7-0a2f1d3c4b01';
    await listKnowledge({ accessLevel: 'restricted', tag }, reader);
    const p = calls[0]!.url.searchParams;
    expect(p.get('filter[field_access_level]')).toBe('restricted');
    expect(p.get('filter[field_tags.id]')).toBe(tag);
  });

  it.each([
    ['anonymous', anonymous],
    ['reader', reader],
  ])(
    '[AC-S07-06] status=any is 403 for %s, without calling Drupal for content',
    async (_, auth) => {
      const { calls } = mockCms(on(NODES, { body: collection }));
      const err = await rejection(listKnowledge({ status: 'any' }, auth));
      expect([err.status, err.code]).toEqual([403, 'forbidden']);
      expect(calls).toHaveLength(0);
    },
  );

  it('[AC-S07-06] status=any for an editor drops the status filter; draft filters status 0', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    await listKnowledge({ status: 'any' }, editor);
    await listKnowledge({ status: 'draft' }, editor);
    expect(calls[0]!.url.searchParams.has('filter[status]')).toBe(false);
    expect(calls[1]!.url.searchParams.get('filter[status]')).toBe('0');
  });

  it('looks up the roles of a raw bearer token before allowing status=any', async () => {
    const { calls } = mockCms(
      on('/oauth/debug', { body: { roles: ['authenticated', 'editor'] } }),
      on(NODES, { body: collection }),
    );
    await listKnowledge({ status: 'any' }, { kind: 'bearer', token: 't' });
    expect(calls.map((c) => c.url.pathname)).toEqual(['/oauth/debug', NODES]);
  });

  it('[AC-S07-05] validates the query object it is given', async () => {
    mockCms(on(NODES, { body: collection }));
    const err = await rejection(listKnowledge({ pageSize: 51 }, anonymous));
    expect(err.status).toBe(400);
  });

  it('[AC-S07-09] an unreachable CMS is 503 upstream_unavailable', async () => {
    mockCms(on(NODES, new TypeError('fetch failed')));
    const err = await rejection(listKnowledge({}, anonymous));
    expect([err.status, err.code]).toEqual([503, 'upstream_unavailable']);
  });

  it('[AC-S07-09] a hung CMS is 503 within the timeout', async () => {
    vi.stubEnv('CMS_TIMEOUT_MS', '50');
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_: unknown, init?: RequestInit) =>
          new Promise((_resolve, reject) =>
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)),
          ),
      ),
    );
    const started = Date.now();
    const err = await rejection(listKnowledge({}, anonymous));
    expect(err.status).toBe(503);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('a missing collection route (CMS not installed) is 503, not 404', async () => {
    mockCms(on(NODES, { status: 404, body: notFoundDoc }));
    const err = await rejection(listKnowledge({}, anonymous));
    expect([err.status, err.code]).toEqual([503, 'upstream_unavailable']);
  });

  it('a CMS 5xx is 503; an invalid token (CMS 401) is 401', async () => {
    mockCms(on(NODES, { status: 500, body: 'boom' }));
    expect((await rejection(listKnowledge({}, anonymous))).status).toBe(503);
    mockCms(on(NODES, { status: 401, body: { errors: [] } }));
    const err = await rejection(listKnowledge({}, reader));
    expect([err.status, err.code]).toEqual([401, 'authentication_required']);
  });
});

describe('getKnowledge', () => {
  const ID = '117301c6-71f0-5313-9837-99db2a0d65e3';

  it('[AC-S07-07] returns the KnowledgeDetail of the item', async () => {
    const { calls } = mockCms(on(`${NODES}/${ID}`, { body: detail }));
    const item = await getKnowledge(ID, reader);
    expect(item.id).toBe(ID);
    expect(item.tags).toHaveLength(2);
    expect(calls[0]!.url.searchParams.get('include')).toBe(
      'field_category,field_tags,field_featured_image,field_supporting_document',
    );
  });

  it('[AC-S07-07] anonymous on a restricted item: 401', async () => {
    mockCms(on(NODES, { status: 403, body: forbiddenRestricted }));
    const err = await rejection(getKnowledge(ID, anonymous));
    expect([err.status, err.code]).toEqual([401, 'authentication_required']);
  });

  it('[AC-S07-07] anonymous or reader on a draft: 404', async () => {
    mockCms(on(NODES, { status: 403, body: forbidden }));
    expect((await rejection(getKnowledge(ID, anonymous))).status).toBe(404);
    expect((await rejection(getKnowledge(ID, reader))).status).toBe(404);
  });

  it('unknown id: 404; malformed id: 400 without calling Drupal', async () => {
    const { calls } = mockCms(on(NODES, { status: 404, body: notFoundDoc }));
    expect((await rejection(getKnowledge(ID, anonymous))).code).toBe('not_found');
    expect((await rejection(getKnowledge('nope', anonymous))).status).toBe(400);
    expect(calls).toHaveLength(1);
  });
});

describe('listCategories', () => {
  it('returns {id, name} sorted by name, fetched anonymously', async () => {
    const { calls } = mockCms(on('/jsonapi/taxonomy_term/category', { body: categories }));
    expect(await listCategories()).toEqual([
      { id: '311662c5-36dc-5879-87cf-be9c248f97a4', name: 'Events' },
      { id: 'debf5204-0e37-5a9d-9816-63812e14b73b', name: 'Guidance' },
      { id: '7dff68a0-5ec2-5983-8117-48e56dc8ed98', name: 'News' },
    ]);
    expect(calls[0]!.url.searchParams.get('sort')).toBe('name');
    expect(calls[0]!.headers.get('authorization')).toBeNull();
  });
});
