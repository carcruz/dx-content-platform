import type { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { isExpired, revokeSession, sealSession, unsealSession } from '@/lib/auth/session';
import { parseRoles } from '@/lib/auth/oauth';
import { isPdf, sniffImage } from './file-types';
import { zodDetails } from './request';
import { safeFilename, violationDetails } from './write';
import { knowledgeInputSchema, knowledgePatchSchema, splitTags } from './write-schemas';

const valid = {
  title: 'A title',
  summary: 'A summary',
  body: '<p>Body</p>',
  categoryId: '311662c5-36dc-5879-87cf-be9c248f97a4',
  contentOwner: 'Team',
  publishedAt: '2026-12-09',
  accessLevel: 'public',
  status: 'draft',
};

const fieldsOf = (input: unknown, schema: z.ZodType = knowledgeInputSchema) => {
  const r = schema.safeParse(input);
  return r.success ? [] : zodDetails(r.error).map((d) => d.field);
};

describe('write schemas (S08, shared with the S10 form)', () => {
  it('[AC-S08-03] accepts a valid input and names each missing required field', () => {
    expect(fieldsOf(valid)).toEqual([]);
    for (const field of Object.keys(valid)) {
      const input: Record<string, unknown> = { ...valid };
      delete input[field];
      expect(fieldsOf(input)).toEqual([field]);
    }
  });

  it('[AC-S08-03] blank strings count as missing; limits are enforced', () => {
    expect(fieldsOf({ ...valid, title: '   ' })).toEqual(['title']);
    expect(fieldsOf({ ...valid, title: 'x'.repeat(256) })).toEqual(['title']);
    expect(fieldsOf({ ...valid, tagNames: Array(11).fill('t') })).toEqual(['tagNames']);
    expect(fieldsOf({ ...valid, publishedAt: '09/12/2026' })).toEqual(['publishedAt']);
    expect(fieldsOf({ ...valid, accessLevel: 'secret' })).toEqual(['accessLevel']);
    expect(fieldsOf({ ...valid, extra: 1 })).toEqual(['extra']);
  });

  it('[AC-S08-09] a featured image needs alt text', () => {
    const id = '563bb650-afb9-4298-94b8-14a4a5a01570';
    expect(fieldsOf({ ...valid, featuredImage: { id } })).toEqual(['featuredImage.alt']);
    expect(fieldsOf({ ...valid, featuredImage: { id, alt: ' ' } })).toEqual(['featuredImage.alt']);
    expect(fieldsOf({ ...valid, featuredImage: { id, alt: 'Grey square' } })).toEqual([]);
    expect(fieldsOf({ ...valid, featuredImage: null })).toEqual([]);
  });

  it('patch takes any non-empty subset', () => {
    expect(fieldsOf({ status: 'published' }, knowledgePatchSchema)).toEqual([]);
    expect(fieldsOf({}, knowledgePatchSchema)).toEqual(['input']);
  });

  it('[AC-S08-11] splitTags trims, drops empties and dedupes case-insensitively', () => {
    expect(splitTags(' Genomics, genomics ,, Proteins ')).toEqual(['Genomics', 'Proteins']);
  });
});

describe('Drupal 422 mapping', () => {
  it('maps JSON:API source pointers to API field names', () => {
    const body = {
      errors: [
        {
          detail: 'title: This value should not be null.',
          source: { pointer: '/data/attributes/title' },
        },
        {
          detail: 'field_category.0: bad',
          source: { pointer: '/data/relationships/field_category' },
        },
        { detail: 'Something odd' },
      ],
    };
    expect(violationDetails(body)).toEqual([
      { field: 'title', message: 'This value should not be null.' },
      { field: 'categoryId', message: 'bad' },
      { field: 'body', message: 'Something odd' },
    ]);
  });
});

describe('file type sniffing (AC-S08-08)', () => {
  it('reads PNG dimensions and rejects text named .png', () => {
    const png = new Uint8Array(33);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    png.set(
      [...'IHDR'].map((c) => c.charCodeAt(0)),
      12,
    );
    png.set([0, 0, 0, 7, 0, 0, 0, 5], 16);
    expect(sniffImage(png)).toEqual({ mime: 'image/png', ext: 'png', width: 7, height: 5 });
    expect(sniffImage(new TextEncoder().encode('not an image at all, only some text'))).toBeNull();
  });

  it('reads JPEG dimensions from the SOF segment', () => {
    const jpeg = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x20,
      0x00, 0x30, 0x03, 0, 0, 0, 0, 0, 0,
    ]);
    expect(sniffImage(jpeg)).toMatchObject({ mime: 'image/jpeg', width: 48, height: 32 });
  });

  it('recognises PDFs and builds safe file names', () => {
    expect(isPdf(new TextEncoder().encode('%PDF-1.7'))).toBe(true);
    expect(isPdf(new TextEncoder().encode('<html>'))).toBe(false);
    expect(safeFilename('../../etc/pass wd.png', 'png', 'image')).toBe('etc_pass_wd.png');
    expect(safeFilename('', 'pdf', 'document')).toBe('document.pdf');
  });
});

describe('session cookie (S06, D27)', () => {
  const secret = 'x'.repeat(40);
  const session = {
    sid: 'sid-1',
    accessToken: 'a',
    refreshToken: 'r',
    expiresAt: Date.now() + 60_000,
    user: { name: 'reader', roles: ['reader'] },
  };

  it('[AC-S06-01] round-trips and hides the tokens', () => {
    const sealed = sealSession(session, secret);
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain('reader');
    expect(unsealSession(sealed, secret)).toEqual(session);
  });

  it('[AC-S06-08] rejects tampering, a different secret and revoked sessions', () => {
    const sealed = sealSession(session, secret);
    const flipped = sealed.slice(0, -2) + (sealed.endsWith('AA') ? 'BB' : 'AA');
    expect(unsealSession(flipped, secret)).toBeNull();
    expect(unsealSession(sealed, 'y'.repeat(40))).toBeNull();
    expect(unsealSession('garbage', secret)).toBeNull();
    revokeSession('sid-1');
    expect(unsealSession(sealed, secret)).toBeNull();
  });

  it('[AC-S06-08] treats a token close to expiry as expired', () => {
    expect(isExpired({ ...session, expiresAt: Date.now() + 10_000 })).toBe(true);
    expect(isExpired({ ...session, expiresAt: Date.now() + 120_000 })).toBe(false);
  });

  it('parses roles in both shapes Drupal returns', () => {
    expect(parseRoles({ 0: 'authenticated', 2: 'editor' })).toEqual(['authenticated', 'editor']);
    expect(parseRoles(['authenticated', 'reader'])).toEqual(['authenticated', 'reader']);
    expect(parseRoles(null)).toEqual([]);
  });
});
