// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import type { Auth } from '@/lib/api/types';
import { getKnowledge, listCategories, listKnowledge, listTags } from './knowledge';
import seed from './seed.json';

const anonymous: Auth = { kind: 'anonymous' };
const reader: Auth = { kind: 'bearer', token: 'reader' };
const editor: Auth = { kind: 'bearer', token: 'editor' };

const find = (pred: (i: (typeof seed.items)[number]) => boolean) => {
  const item = seed.items.find(pred);
  if (!item) throw new Error('seed item not found');
  return item;
};
const research = seed.categories.find((c) => c.name === 'Research')!.uuid;

async function apiError(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error('expected an ApiError');
}

describe('API mock (API_MOCK=1)', () => {
  it('serves an exact copy of the CMS seed fixture', () => {
    const source = readFileSync(
      path.resolve(__dirname, '../../../cms/scripts/seed/content.json'),
      'utf8',
    );
    expect(seed).toEqual(JSON.parse(source));
  });

  it('lists only public published items to anonymous users, 10 per page', async () => {
    const res = await listKnowledge({}, anonymous);
    const expected = seed.items.filter(
      (i) => i.accessLevel === 'public' && i.status === 'published',
    );
    expect(res.meta).toEqual({
      total: expected.length,
      page: 1,
      pageSize: 10,
      totalPages: Math.ceil(expected.length / 10),
    });
    expect(res.data.every((i) => i.accessLevel === 'public' && i.status === 'published')).toBe(
      true,
    );
    expect(res.links.next).toContain('page=2');
    expect(res.links.prev).toBeNull();
  });

  it('sorts by published date, newest first, by default', async () => {
    const { data } = await listKnowledge({ pageSize: 50 }, anonymous);
    const dates = data.map((i) => i.publishedAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('matches the seed search fixtures', async () => {
    const { keyword, expected, noResultsKeyword } = seed.searchFixtures;
    expect((await listKnowledge({ q: keyword }, anonymous)).meta.total).toBe(expected.anonymous);
    expect((await listKnowledge({ q: keyword }, reader)).meta.total).toBe(expected.reader);
    expect((await listKnowledge({ q: keyword }, editor)).meta.total).toBe(expected.editor);
    expect((await listKnowledge({ q: keyword, status: 'any' }, editor)).meta.total).toBe(
      expected.editorAny,
    );
    expect((await listKnowledge({ q: noResultsKeyword }, anonymous)).data).toEqual([]);
  });

  it('searches title and summary case-insensitively', async () => {
    const { data } = await listKnowledge({ q: 'GENOME' }, anonymous);
    expect(data.every((i) => `${i.title} ${i.summary}`.toLowerCase().includes('genome'))).toBe(
      true,
    );
  });

  it('filters by category and keeps the keyword', async () => {
    const { data } = await listKnowledge({ q: 'genome', category: research }, anonymous);
    expect(data.map((i) => i.title)).toEqual([find((i) => i.key === 'research-1').title]);
  });

  it('paginates and returns an empty page beyond the last one', async () => {
    const page2 = await listKnowledge({ page: 2, pageSize: 5 }, anonymous);
    const all = await listKnowledge({ pageSize: 50 }, anonymous);
    expect(page2.data.map((i) => i.id)).toEqual(all.data.slice(5, 10).map((i) => i.id));
    expect((await listKnowledge({ page: 999 }, anonymous)).data).toEqual([]);
  });

  it('rejects invalid parameters with 400 and unknown categories with 422', async () => {
    expect((await apiError(listKnowledge({ q: 'a' }, anonymous))).status).toBe(400);
    expect((await apiError(listKnowledge({ pageSize: 51 }, anonymous))).status).toBe(400);
    expect((await apiError(listKnowledge({ page: 0 }, anonymous))).status).toBe(400);
    const unknown = await apiError(
      listKnowledge({ category: '00000000-0000-4000-8000-000000000000' }, anonymous),
    );
    expect([unknown.status, unknown.code]).toEqual([422, 'validation_failed']);
  });

  it('only lets editors list drafts', async () => {
    expect((await apiError(listKnowledge({ status: 'any' }, anonymous))).status).toBe(403);
    expect((await apiError(listKnowledge({ status: 'draft' }, reader))).status).toBe(403);
    const drafts = await listKnowledge({ status: 'draft', pageSize: 50 }, editor);
    expect(drafts.meta.total).toBe(seed.items.filter((i) => i.status === 'draft').length);
  });

  it('returns the detail shape for a public item', async () => {
    const item = find((i) => i.accessLevel === 'public' && !!i.supportingDocument);
    const detail = await getKnowledge(item.uuid, anonymous);
    expect(detail.body).toBe(item.body);
    expect(detail.tags.map((t) => t.name)).toEqual(item.tags);
    expect(detail.supportingDocument?.url).toBe(`/api/v1/files/${item.uuid}`);
  });

  it('answers 401 for restricted items opened anonymously, 404 for drafts and unknown ids', async () => {
    const restricted = find((i) => i.accessLevel === 'restricted' && i.status === 'published');
    const draft = find((i) => i.accessLevel === 'public' && i.status === 'draft');
    const e401 = await apiError(getKnowledge(restricted.uuid, anonymous));
    expect([e401.status, e401.code]).toEqual([401, 'authentication_required']);
    expect((await getKnowledge(restricted.uuid, reader)).id).toBe(restricted.uuid);
    expect((await apiError(getKnowledge(draft.uuid, reader))).status).toBe(404);
    expect((await getKnowledge(draft.uuid, editor)).status).toBe('draft');
    expect((await apiError(getKnowledge('nope', anonymous))).status).toBe(404);
  });

  it('lists categories and tags', async () => {
    expect((await listCategories()).map((c) => c.id).sort()).toEqual(
      seed.categories.map((c) => c.uuid).sort(),
    );
    expect((await listTags()).length).toBe(new Set(seed.items.flatMap((i) => i.tags)).size);
  });
});
