// @vitest-environment node
// Route handlers against a mocked CMS: the HTTP-level rules of spec S07 that do not
// need real Drupal (headers, error shape, validation, logging). Stack-level proof of
// the same ACs lives in tests/integration/api-read.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import collection from '@/lib/api/__fixtures__/node-collection.json';
import detail from '@/lib/api/__fixtures__/node-detail.json';
import forbiddenRestricted from '@/lib/api/__fixtures__/error-403-restricted.json';
import filePdf from '@/lib/api/__fixtures__/file-pdf.json';
import categories from '@/lib/api/__fixtures__/categories.json';
import { mockCms, on } from '@/lib/api/__fixtures__/mock-cms';
// Outside a Next.js request scope `connection()` throws; it only marks the routes dynamic.
vi.mock('next/server', () => ({ connection: async () => undefined }));

import { GET as listGET } from './knowledge/route';
import { GET as detailGET } from './knowledge/[id]/route';
import { GET as categoriesGET } from './categories/route';
import { GET as fileGET } from './files/[id]/route';
import { GET as openapiGET } from './openapi.json/route';

const BASE = 'http://localhost:3000/api/v1';
const NODES = '/jsonapi/node/knowledge_content';
const ITEM = '117301c6-71f0-5313-9837-99db2a0d65e3';
const FILE = '6d1e9a40-2c3b-4b8f-a0de-7f3c2b1a9e55';

const get = (path: string, headers: Record<string, string> = {}) =>
  new Request(`${BASE}${path}`, { headers });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

let logs: string[];
beforeEach(() => {
  vi.stubEnv('CMS_INTERNAL_URL', 'http://cms:8080');
  vi.stubEnv('CMS_PUBLIC_URL', 'http://localhost:8080');
  logs = [];
  vi.spyOn(console, 'log').mockImplementation((line: string) => void logs.push(line));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GET /api/v1/knowledge', () => {
  it('[AC-S07-01] returns the list shape as JSON', async () => {
    mockCms(on(NODES, { body: collection }));
    const res = await listGET(get('/knowledge'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(['data', 'links', 'meta']);
    expect(body.meta).toEqual({ total: 12, page: 1, pageSize: 10, totalPages: 2 });
  });

  it.each(['pageSize=51', 'page=0', 'q=a', 'foo=bar'])(
    '[AC-S07-05] %s -> 400 with the error shape and field details',
    async (qs) => {
      const { calls } = mockCms(on(NODES, { body: collection }));
      const res = await listGET(get(`/knowledge?${qs}`));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatchObject({ status: 400, code: 'bad_request' });
      expect(body.error.details).toContainEqual(
        expect.objectContaining({ field: qs.split('=')[0] }),
      );
      expect(calls).toHaveLength(0);
    },
  );

  it('[AC-S07-06] status=any as anonymous -> 403 forbidden', async () => {
    mockCms(on(NODES, { body: collection }));
    const res = await listGET(get('/knowledge?status=any'));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('forbidden');
  });

  it('[AC-S07-09] CMS down -> 503 upstream_unavailable in the error shape', async () => {
    mockCms(on('/', new TypeError('fetch failed')));
    const res = await listGET(get('/knowledge'));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      error: {
        status: 503,
        code: 'upstream_unavailable',
        message: expect.any(String),
      },
    });
  });

  it('[AC-S07-10] anonymous success is publicly cacheable for 60s, varying on credentials', async () => {
    mockCms(on(NODES, { body: collection }));
    const res = await listGET(get('/knowledge'));
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
    expect(res.headers.get('vary')).toBe('Cookie, Authorization');
  });

  it('[AC-S07-10] authenticated success is private, no-store', async () => {
    mockCms(on(NODES, { body: collection }));
    const res = await listGET(get('/knowledge', { Authorization: 'Bearer abc.def' }));
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('errors are never cached', async () => {
    const res = await listGET(get('/knowledge?foo=bar'));
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('[AC-S07-11] echoes X-Request-Id when sent, and forwards it to the CMS', async () => {
    const { calls } = mockCms(on(NODES, { body: collection }));
    const res = await listGET(get('/knowledge', { 'X-Request-Id': 'abc-123' }));
    expect(res.headers.get('x-request-id')).toBe('abc-123');
    expect(calls[0]!.headers.get('x-request-id')).toBe('abc-123');
  });

  it('[AC-S07-11] generates X-Request-Id when absent (or unsafe), on errors too', async () => {
    mockCms(on(NODES, { body: collection }));
    const ok = await listGET(get('/knowledge'));
    const bad = await listGET(get('/knowledge?foo=bar', { 'X-Request-Id': '<script> id' }));
    for (const res of [ok, bad]) {
      expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it('logs one JSON line per request, with the role and never the token', async () => {
    mockCms(on(NODES, { body: collection }));
    await listGET(
      get('/knowledge', { Authorization: 'Bearer secret-token', 'X-Request-Id': 'r1' }),
    );
    expect(logs).toHaveLength(1);
    const line = JSON.parse(logs[0]!);
    expect(line).toMatchObject({
      level: 'info',
      requestId: 'r1',
      method: 'GET',
      route: '/api/v1/knowledge',
      status: 200,
      user: 'authenticated',
    });
    expect(typeof line.ts).toBe('string');
    expect(typeof line.durationMs).toBe('number');
    expect(logs[0]).not.toContain('secret-token');
  });
});

describe('GET /api/v1/knowledge/{id}', () => {
  it('[AC-S07-07] returns { data: KnowledgeDetail }', async () => {
    mockCms(on(`${NODES}/${ITEM}`, { body: detail }));
    const res = await detailGET(get(`/knowledge/${ITEM}`), params(ITEM));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toMatchObject({ id: ITEM, accessLevel: 'restricted', status: 'published' });
  });

  it('[AC-S07-12] the body served over HTTP has no <script>', async () => {
    mockCms(on(`${NODES}/${ITEM}`, { body: detail }));
    const res = await detailGET(get(`/knowledge/${ITEM}`), params(ITEM));
    expect(await res.text()).not.toMatch(/<script|onclick|onerror|javascript:/i);
  });

  it('[AC-S07-07] anonymous on a restricted item -> 401 authentication_required', async () => {
    mockCms(on(NODES, { status: 403, body: forbiddenRestricted }));
    const res = await detailGET(get(`/knowledge/${ITEM}`), params(ITEM));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('authentication_required');
  });

  it('a malformed id -> 400', async () => {
    const res = await detailGET(get('/knowledge/abc'), params('abc'));
    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/files/{id}', () => {
  it('streams the PDF with the caller credentials', async () => {
    const { calls } = mockCms(
      on(`/jsonapi/file/file/${FILE}`, { body: filePdf }),
      on('/system/files/', { body: '%PDF-1.7 test', headers: { 'Content-Length': '13' } }),
    );
    const res = await fileGET(get(`/files/${FILE}`, { Authorization: 'Bearer t' }), params(FILE));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="guidance-3.pdf"');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(await res.text()).toBe('%PDF-1.7 test');
    expect(calls.map((c) => c.headers.get('authorization'))).toEqual(['Bearer t', 'Bearer t']);
  });

  it('anonymous without access -> 401; signed in without access -> 404', async () => {
    mockCms(on('/jsonapi/file/file/', { status: 403, body: { errors: [] } }));
    const anon = await fileGET(get(`/files/${FILE}`), params(FILE));
    const reader = await fileGET(
      get(`/files/${FILE}`, { Authorization: 'Bearer t' }),
      params(FILE),
    );
    expect([anon.status, reader.status]).toEqual([401, 404]);
  });

  it('only serves PDFs', async () => {
    const image = structuredClone(filePdf);
    image.data.attributes.filemime = 'image/png';
    mockCms(on('/jsonapi/file/file/', { body: image }));
    const res = await fileGET(get(`/files/${FILE}`), params(FILE));
    expect(res.status).toBe(404);
  });
});

describe('taxonomy and docs', () => {
  it('GET /categories -> { data: Term[] }', async () => {
    mockCms(on('/jsonapi/taxonomy_term/category', { body: categories }));
    const res = await categoriesGET(get('/categories'));
    expect(res.status).toBe(200);
    expect((await res.json()).data).toHaveLength(3);
  });

  it('GET /openapi.json serves the contract', async () => {
    const res = await openapiGET(get('/openapi.json'));
    expect(res.status).toBe(200);
    expect((await res.json()).paths['/knowledge']).toBeDefined();
  });
});
