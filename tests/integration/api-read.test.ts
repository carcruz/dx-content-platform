import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { assertMatchesContract } from '../support/contract.js';
import { env, repoRoot, type SignedInRole } from '../support/env.js';
import { api, drupalToken, jsonapi } from '../support/http.js';
import { categoryId, sample, seed, visibleTo } from '../support/seed.js';

// Spec S07: docs/specs/S07-api-read.md, against the live stack through /api/v1.
// Signed-in callers use bearer passthrough (a Drupal token from the `other` OAuth client),
// the channel S07 supports; the cookie session arrives with S06.
//
// `it.fails` = needs the real Drupal from the CMS lane (S02-S05: content model, seed,
// access grants, OAuth). Flip each to `it` once the CMS lane is merged.

interface Summary {
  id: string;
  title: string;
  category: { id: string; name: string };
  publishedAt: string;
  updatedAt: string;
  accessLevel: string;
  status: string;
}
interface List {
  data: Summary[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
  links: { self: string; next: string | null; prev: string | null };
}
interface ErrorBody {
  error: { status: number; code: string; message: string; details?: { field: string }[] };
}

const bearer = async (role: SignedInRole) => ({
  Authorization: `Bearer ${await drupalToken(role)}`,
});
const asRole = async (role: 'anonymous' | SignedInRole) =>
  role === 'anonymous' ? {} : await bearer(role);
const ids = (list: List) => list.data.map((i) => i.id);

describe('S07 API v1 read', () => {
  it('[AC-S07-01] anonymous list: only public published items, total 12, pageSize 10', async () => {
    const res = await api<List>('/knowledge');
    expect(res.status).toBe(200);
    expect(res.body.meta).toMatchObject({ total: 12, page: 1, pageSize: 10, totalPages: 2 });
    expect(res.body.data).toHaveLength(10);
    const all = await api<List>('/knowledge?pageSize=50');
    expect(ids(all.body).sort()).toEqual(
      visibleTo('anonymous')
        .map((i) => i.uuid)
        .sort(),
    );
  });

  it('[AC-S07-02] q=genome follows the S05 counts; q=zebrafish is an empty 200', async () => {
    const { keyword, expected, noResultsKeyword } = seed.searchFixtures;
    const anon = await api<List>(`/knowledge?q=${keyword}`);
    expect(anon.body.meta.total).toBe(expected.anonymous);
    const reader = await api<List>(`/knowledge?q=${keyword}`, { headers: await bearer('reader') });
    expect(reader.body.meta.total).toBe(expected.reader);
    const drafts = seed.items.filter((i) => i.status === 'draft').map((i) => i.uuid);
    expect(ids(reader.body).some((id) => drafts.includes(id))).toBe(false);
    const none = await api<List>(`/knowledge?q=${noResultsKeyword}`);
    expect(none.status).toBe(200);
    expect(none.body.data).toEqual([]);
    expect(none.body.meta.total).toBe(0);
  });

  it('[AC-S07-03] category filter returns only that category; unknown uuid is 422', async () => {
    const research = categoryId('Research');
    const res = await api<List>(`/knowledge?category=${research}&pageSize=50`);
    expect(res.status).toBe(200);
    const expected = visibleTo('anonymous').filter((i) => i.category === 'Research');
    expect(ids(res.body).sort()).toEqual(expected.map((i) => i.uuid).sort());
    expect(res.body.data.every((i) => i.category.id === research)).toBe(true);

    const unknown = await api<ErrorBody>(
      '/knowledge?category=00000000-0000-4000-8000-000000000000',
    );
    expect(unknown.status).toBe(422);
    expect(unknown.body.error.code).toBe('validation_failed');
  });

  it('[AC-S07-04] page=2&pageSize=5 is items 6-10 of the default sort, with links', async () => {
    const all = await api<List>('/knowledge?pageSize=50');
    const page2 = await api<List>('/knowledge?page=2&pageSize=5');
    expect(page2.status).toBe(200);
    expect(ids(page2.body)).toEqual(ids(all.body).slice(5, 10));
    expect(page2.body.links).toEqual({
      self: '/api/v1/knowledge?page=2&pageSize=5',
      next: '/api/v1/knowledge?page=3&pageSize=5',
      prev: '/api/v1/knowledge?pageSize=5',
    });
    const beyond = await api<List>('/knowledge?page=999');
    expect(beyond.status).toBe(200);
    expect(beyond.body.data).toEqual([]);
  });

  it.each(['pageSize=51', 'page=0', 'q=a', 'foo=bar'])(
    '[AC-S07-05] %s is a 400 with the error shape and a field detail',
    async (qs) => {
      const res = await api<ErrorBody>(`/knowledge?${qs}`);
      expect(res.status).toBe(400);
      expect(res.body.error).toMatchObject({ status: 400, code: 'bad_request' });
      expect(res.body.error.details?.map((d) => d.field)).toContain(qs.split('=')[0]);
    },
  );

  it('[AC-S07-06] status=any is 403 for anonymous', async () => {
    const res = await api<ErrorBody>('/knowledge?status=any');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('[AC-S07-06] status=any is 403 for reader and returns all 24 items for editor', async () => {
    const reader = await api<ErrorBody>('/knowledge?status=any', {
      headers: await bearer('reader'),
    });
    expect(reader.status).toBe(403);
    // `[test]` items from the write suites are listed too: walk every page, compare the seed.
    const seeded = new Set(seed.items.map((i) => i.uuid));
    const found: string[] = [];
    for (let page = 1; page < 20; page++) {
      const editor = await api<List>(`/knowledge?status=any&pageSize=50&page=${page}`, {
        headers: await bearer('editor'),
      });
      expect(editor.status).toBe(200);
      found.push(...ids(editor.body).filter((id) => seeded.has(id)));
      if (editor.body.data.length < 50) break;
    }
    expect(found.sort()).toEqual([...seeded].sort());
  });

  // The S05 detail matrix for the api-v1 channel.
  const matrix = {
    anonymous: { PP: 200, RP: 401, PD: 404, RD: 404 },
    reader: { PP: 200, RP: 200, PD: 404, RD: 404 },
    editor: { PP: 200, RP: 200, PD: 200, RD: 200 },
  } as const;
  const items = {
    PP: sample('public', 'published'),
    RP: sample('restricted', 'published'),
    PD: sample('public', 'draft'),
    RD: sample('restricted', 'draft'),
  };
  it('[AC-S07-07] detail returns KnowledgeDetail and follows the S05 matrix', async () => {
    const results: Record<string, number> = {};
    for (const role of ['anonymous', 'reader', 'editor'] as const) {
      for (const key of ['PP', 'RP', 'PD', 'RD'] as const) {
        const res = await api(`/knowledge/${items[key].uuid}`, { headers: await asRole(role) });
        results[`${role} ${key}`] = res.status;
        assertMatchesContract('getKnowledge', res.status, res.body);
      }
    }
    const expected = Object.fromEntries(
      Object.entries(matrix).flatMap(([role, row]) =>
        Object.entries(row).map(([key, status]) => [`${role} ${key}`, status]),
      ),
    );
    expect(results).toEqual(expected);
  });

  it('[AC-S07-10] anonymous 200s are public, max-age=60; authenticated are private, no-store', async () => {
    const anon = await api('/knowledge');
    expect(anon.status).toBe(200);
    expect(anon.headers.get('cache-control')).toBe('public, max-age=60');
    // Next.js adds its own RSC and compression values to Vary; ours must be among them.
    expect(anon.headers.get('vary')).toMatch(/\bCookie, Authorization\b/);
    const reader = await api('/knowledge', { headers: await bearer('reader') });
    expect(reader.status).toBe(200);
    expect(reader.headers.get('cache-control')).toBe('private, no-store');
  });

  it('[AC-S07-11] X-Request-Id is echoed when sent and generated when not', async () => {
    const sent = await api('/knowledge?foo=bar', { headers: { 'X-Request-Id': 'ac-s07-11-test' } });
    expect(sent.headers.get('x-request-id')).toBe('ac-s07-11-test');
    const generated = await api('/openapi.json');
    expect(generated.status).toBe(200);
    expect(generated.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('[AC-S07-11] the request id reaches the CMS on successful reads too', async () => {
    const res = await api('/knowledge', { headers: { 'X-Request-Id': 'ac-s07-11-ok' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('ac-s07-11-ok');
  });

  it('[AC-S07-12] a <script> saved in the body never reaches the API output', async () => {
    const headers = await bearer('editor');
    const created = await jsonapi<{ data: { id: string } }>('/node/knowledge_content', {
      method: 'POST',
      headers,
      body: {
        data: {
          type: 'node--knowledge_content',
          attributes: {
            title: `[test] sanitise ${Date.now()}`,
            field_summary: { value: 'Sanitisation check.' },
            body: { value: '<p>safe</p><script>alert("ac-s07-12")</script>', format: 'basic_html' },
            field_content_owner: 'QA',
            field_published_date: '2026-12-09',
            field_access_level: 'public',
          },
          relationships: {
            field_category: {
              data: { type: 'taxonomy_term--category', id: categoryId('Research') },
            },
          },
        },
      },
    });
    expect(created.status).toBe(201);
    const res = await api<{ data: { body: string } }>(`/knowledge/${created.body.data.id}`, {
      headers,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.body).toContain('safe');
    expect(res.body.data.body).not.toMatch(/<script|ac-s07-12/i);
  });

  const sortCases: [string, (a: Summary, b: Summary) => number][] = [
    ['-publishedAt', (a, b) => b.publishedAt.localeCompare(a.publishedAt)],
    ['publishedAt', (a, b) => a.publishedAt.localeCompare(b.publishedAt)],
    ['title', (a, b) => (a.title.toUpperCase() < b.title.toUpperCase() ? -1 : 1)],
    ['-title', (a, b) => (a.title.toUpperCase() > b.title.toUpperCase() ? -1 : 1)],
    ['-updatedAt', (a, b) => b.updatedAt.localeCompare(a.updatedAt)],
  ];
  it('[AC-S07-13] each allowed sort orders the results correctly', async () => {
    for (const [sort, compare] of sortCases) {
      const res = await api<List>(`/knowledge?sort=${sort}&pageSize=50`);
      expect(res.status, sort).toBe(200);
      for (let i = 1; i < res.body.data.length; i++) {
        expect(compare(res.body.data[i - 1]!, res.body.data[i]!), sort).toBeLessThanOrEqual(0);
      }
    }
  });
});

// Last: kills and restarts the cms container.
describe('S07 upstream failure', () => {
  const docker = (...args: string[]) =>
    execFileSync('docker', args, { cwd: repoRoot, encoding: 'utf8' }).trim();

  it('[AC-S07-09] with cms stopped, /knowledge is 503 within 5s and /api/health stays 200', async () => {
    // `docker kill` on the container, not `compose stop`: it is immediate and does not
    // touch services that depend on cms (the frontend must keep running).
    docker('kill', docker('compose', 'ps', '-q', 'cms'));
    try {
      const started = Date.now();
      const res = await api<ErrorBody>('/knowledge');
      expect(Date.now() - started).toBeLessThan(5000);
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('upstream_unavailable');
      assertMatchesContract('listKnowledge', 503, res.body);
      const health = await fetch(`${env.frontendUrl}/api/health`);
      expect(health.status).toBe(200);
    } finally {
      docker('compose', 'up', '-d', '--wait', 'cms');
    }
  }, 180_000);
});
