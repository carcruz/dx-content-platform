import { afterAll, describe, expect, it } from 'vitest';
import { unpublishTestItems } from '../support/cleanup.js';
import { assertMatchesContract } from '../support/contract.js';
import { env } from '../support/env.js';
import { fileForm, pdf, png } from '../support/files.js';
import { api, drupalToken, jsonapi, login } from '../support/http.js';
import { categoryId, sample } from '../support/seed.js';

// Spec S08: docs/specs/S08-api-write.md. Every item created here is titled `[test] …`.

interface ErrorBody {
  error: { status: number; code: string; details?: { field: string; message: string }[] };
}
interface Detail {
  data: {
    id: string;
    title: string;
    body: string;
    status: string;
    featuredImage: { url: string; alt: string; width: number; height: number } | null;
    supportingDocument: { url: string; filename: string } | null;
    tags: { id: string; name: string }[];
  };
}

const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const validInput = (overrides: Record<string, unknown> = {}) => ({
  title: `[test] api write ${unique()}`,
  summary: 'Created by the S08 write tests.',
  body: '<p>Body of a test item.</p>',
  categoryId: categoryId('Research'),
  tagNames: ['Genomics'],
  contentOwner: 'QA Team',
  publishedAt: '2026-12-09',
  accessLevel: 'public',
  status: 'published',
  ...overrides,
});

async function create(overrides: Record<string, unknown> = {}) {
  const res = await api<Detail>('/knowledge', {
    as: 'editor',
    method: 'POST',
    body: validInput(overrides),
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res;
}

const anonymousCanSee = async (id: string): Promise<boolean> => {
  for (let page = 1; page < 20; page++) {
    const res = await api<{ data: { id: string }[] }>(`/knowledge?pageSize=50&page=${page}`);
    expect(res.status).toBe(200);
    if (res.body.data.some((d) => d.id === id)) return true;
    if (res.body.data.length < 50) return false;
  }
  return false;
};

const fields = (body: unknown) => ((body as ErrorBody).error.details ?? []).map((d) => d.field);

describe('S08 API v1 write', () => {
  // Leaves no published [test] items behind for later suites (E2E-01 counts the listing).
  afterAll(() => unpublishTestItems('api write'));

  it('[AC-S08-01] editor create: 201, Location, contract-valid body, listed for anonymous', async () => {
    const res = await create();
    const id = res.body.data.id;
    expect(res.headers.get('location')).toBe(`/api/v1/knowledge/${id}`);
    assertMatchesContract('createKnowledge', 201, res.body);
    expect(res.body.data.status).toBe('published');
    expect(await anonymousCanSee(id)).toBe(true);
    expect((await api(`/knowledge/${id}`)).status).toBe(200);
  });

  it('[AC-S08-02] anonymous POST/PATCH get 401, reader POST/PATCH get 403', async () => {
    const pp = sample('public', 'published').uuid;
    const anonymous = await api<ErrorBody>('/knowledge', { method: 'POST', body: validInput() });
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('authentication_required');
    expect(
      (await api(`/knowledge/${pp}`, { method: 'PATCH', body: { title: '[test] x' } })).status,
    ).toBe(401);
    const reader = await api<ErrorBody>('/knowledge', {
      as: 'reader',
      method: 'POST',
      body: validInput(),
    });
    expect(reader.status).toBe(403);
    expect(reader.body.error.code).toBe('forbidden');
    const readerPatch = await api(`/knowledge/${pp}`, {
      as: 'reader',
      method: 'PATCH',
      body: { title: '[test] x' },
    });
    expect(readerPatch.status).toBe(403);
    // A reader's bearer token from another client is refused the same way.
    const bearer = { Authorization: `Bearer ${await drupalToken('reader')}` };
    expect(
      (await api('/knowledge', { method: 'POST', body: validInput(), headers: bearer })).status,
    ).toBe(403);
  });

  it('[AC-S08-02] Drupal refuses a reader write on its own (JSON:API with the reader token)', async () => {
    const create = await jsonapi('/node/knowledge_content', {
      as: 'reader',
      method: 'POST',
      body: {
        data: {
          type: 'node--knowledge_content',
          attributes: { title: `[test] reader direct ${unique()}` },
        },
      },
    });
    expect(create.status).toBe(403);
    const pp = sample('public', 'published').uuid;
    const patch = await jsonapi(`/node/knowledge_content/${pp}`, {
      as: 'reader',
      method: 'PATCH',
      body: {
        data: { type: 'node--knowledge_content', id: pp, attributes: { title: '[test] hijack' } },
      },
    });
    expect(patch.status).toBe(403);
  });

  const required = [
    'title',
    'summary',
    'body',
    'categoryId',
    'contentOwner',
    'publishedAt',
    'accessLevel',
    'status',
  ];
  for (const field of required) {
    it(`[AC-S08-03] [AC-S03-02] missing ${field} gives 422 validation_failed naming it`, async () => {
      const input: Record<string, unknown> = validInput();
      delete input[field];
      const res = await api<ErrorBody>('/knowledge', { as: 'editor', method: 'POST', body: input });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('validation_failed');
      expect(fields(res.body)).toEqual([field]);
      assertMatchesContract('createKnowledge', 422, res.body);
    });
  }

  it('[AC-S08-04] malformed JSON gives 400, another content type gives 415', async () => {
    const malformed = await api<ErrorBody>('/knowledge', {
      as: 'editor',
      method: 'POST',
      body: '{"title": ',
    });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('bad_request');
    const form = await api<ErrorBody>('/knowledge', {
      as: 'editor',
      method: 'POST',
      body: 'title=x',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    expect(form.status).toBe(415);
    expect(form.body.error.code).toBe('unsupported_media_type');
  });

  it('[AC-S08-05] an unknown categoryId or featuredImage.id gives 422', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    const category = await api('/knowledge', {
      as: 'editor',
      method: 'POST',
      body: validInput({ categoryId: unknown }),
    });
    expect(category.status).toBe(422);
    expect(fields(category.body)).toEqual(['categoryId']);
    const image = await api('/knowledge', {
      as: 'editor',
      method: 'POST',
      body: validInput({ featuredImage: { id: unknown, alt: 'Nothing' } }),
    });
    expect(image.status).toBe(422);
    expect(fields(image.body)).toEqual(['featuredImage.id']);
  });

  it('[AC-S08-06] PATCH published -> draft hides the item from anonymous users', async () => {
    const { body } = await create();
    const id = body.data.id;
    expect((await api(`/knowledge/${id}`)).status).toBe(200);
    const res = await api<Detail>(`/knowledge/${id}`, {
      as: 'editor',
      method: 'PATCH',
      body: { status: 'draft' },
    });
    expect(res.status).toBe(200);
    assertMatchesContract('updateKnowledge', 200, res.body);
    expect(res.body.data.status).toBe('draft');
    expect(res.body.data.title).toBe(body.data.title);
    expect((await api(`/knowledge/${id}`)).status).toBe(404);
    expect((await api(`/knowledge/${id}`, { as: 'reader' })).status).toBe(404);
    expect(await anonymousCanSee(id)).toBe(false);
  });

  it('[AC-S08-07] PATCH on a non-existent id gives 404', async () => {
    const res = await api<ErrorBody>('/knowledge/00000000-0000-4000-8000-000000000000', {
      as: 'editor',
      method: 'PATCH',
      body: { title: '[test] nobody' },
    });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('[AC-S08-08] image upload: PNG 201, 6 MB 413, text named .png 415', async () => {
    const ok = await api<{ id: string; url: string; width: number; height: number }>(
      '/uploads/images',
      { as: 'editor', method: 'POST', body: fileForm(png(4, 3), 'pixel.png', 'image/png') },
    );
    expect(ok.status).toBe(201);
    assertMatchesContract('uploadImage', 201, ok.body);
    expect(ok.body).toMatchObject({ width: 4, height: 3 });
    const big = Buffer.concat([png(), Buffer.alloc(6 * 1024 * 1024)]);
    const tooBig = await api<ErrorBody>('/uploads/images', {
      as: 'editor',
      method: 'POST',
      body: fileForm(big, 'big.png', 'image/png'),
    });
    expect(tooBig.status).toBe(413);
    expect(tooBig.body.error.code).toBe('payload_too_large');
    const fake = await api<ErrorBody>('/uploads/images', {
      as: 'editor',
      method: 'POST',
      body: fileForm(Buffer.from('just some text, not an image'), 'fake.png', 'image/png'),
    });
    expect(fake.status).toBe(415);
    expect(fake.body.error.code).toBe('unsupported_media_type');
    // Uploads are editor-only too.
    const reader = await api('/uploads/images', {
      as: 'reader',
      method: 'POST',
      body: fileForm(png(), 'pixel.png', 'image/png'),
    });
    expect(reader.status).toBe(403);
  });

  it('[AC-S08-08] a created item shows its uploaded image and alt text', async () => {
    const upload = await api<{ id: string }>('/uploads/images', {
      as: 'editor',
      method: 'POST',
      body: fileForm(png(8, 5), 'with-alt.png', 'image/png'),
    });
    expect(upload.status).toBe(201);
    const { body } = await create({ featuredImage: { id: upload.body.id, alt: 'A grey square' } });
    expect(body.data.featuredImage).toMatchObject({ alt: 'A grey square', width: 8, height: 5 });
  });

  it('[AC-S08-09] a featuredImage without alt gives 422', async () => {
    const upload = await api<{ id: string }>('/uploads/images', {
      as: 'editor',
      method: 'POST',
      body: fileForm(png(), 'no-alt.png', 'image/png'),
    });
    const res = await api('/knowledge', {
      as: 'editor',
      method: 'POST',
      body: validInput({ featuredImage: { id: upload.body.id } }),
    });
    expect(res.status).toBe(422);
    expect(fields(res.body)).toEqual(['featuredImage.alt']);
  });

  it('[AC-S08-10] a <script> in body is stripped before it is stored and returned', async () => {
    const { body } = await create({
      body: '<p>kept</p><script>alert("ac-s08-10")</script><img src="x" onerror="alert(1)">',
    });
    expect(body.data.body).toContain('kept');
    expect(body.data.body).not.toMatch(/<script|ac-s08-10|onerror/i);
    // Stored without it: Drupal's own copy has no script either.
    const stored = await jsonapi<{ data: { attributes: { body: { value: string } } } }>(
      `/node/knowledge_content/${body.data.id}`,
      { as: 'editor' },
    );
    expect(stored.body.data.attributes.body.value).not.toMatch(/<script|ac-s08-10|onerror/i);
  });

  it('[AC-S08-11] unknown tagNames are created, existing ones reused case-insensitively', async () => {
    const fresh = `qa-tag-${unique()}`;
    const first = await create({ tagNames: [fresh, 'genomics'] });
    const tags = first.body.data.tags;
    expect(tags.map((t) => t.name)).toContain(fresh);
    // "genomics" matched the seeded "Genomics" tag instead of creating a duplicate.
    expect(tags.map((t) => t.name)).toContain('Genomics');
    const second = await create({ tagNames: [fresh.toUpperCase()] });
    expect(second.body.data.tags).toEqual([tags.find((t) => t.name === fresh)]);
  });

  it('[AC-S08-12] a cookie-authenticated write from a foreign Origin gives 403', async () => {
    const res = await api<ErrorBody>('/knowledge', {
      as: 'editor',
      method: 'POST',
      body: validInput(),
      headers: { Origin: 'http://evil.example' },
    });
    expect(res.status).toBe(403);
    // The same write with a bearer token needs no Origin: other channels are not browsers.
    const bearer = await fetch(`${env.frontendUrl}/api/v1/knowledge`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await drupalToken('editor')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(validInput()),
    });
    expect(bearer.status).toBe(201);
    expect(await login('editor')).toContain('kh_session=');
  });

  it('[AC-S08-01] supporting PDF upload: 201, then linked from the item', async () => {
    const up = await api<{ id: string; filename: string; sizeBytes: number }>(
      '/uploads/documents',
      { as: 'editor', method: 'POST', body: fileForm(pdf(), 'report.pdf', 'application/pdf') },
    );
    expect(up.status).toBe(201);
    assertMatchesContract('uploadDocument', 201, up.body);
    const notPdf = await api('/uploads/documents', {
      as: 'editor',
      method: 'POST',
      body: fileForm(png(), 'image.pdf', 'application/pdf'),
    });
    expect(notPdf.status).toBe(415);
    const { body } = await create({ supportingDocumentId: up.body.id, accessLevel: 'restricted' });
    expect(body.data.supportingDocument?.filename).toMatch(/\.pdf$/);
    const fileUrl = body.data.supportingDocument!.url.replace(/^\/api\/v1/, '');
    expect((await api(fileUrl, { as: 'reader' })).status).toBe(200);
    expect((await api(fileUrl)).status).toBe(401);
  });
});
