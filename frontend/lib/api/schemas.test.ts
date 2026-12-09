// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import { parseId, parseKnowledgeQuery, searchParamsToObject } from './schemas';

const fromQs = (qs: string) => parseKnowledgeQuery(searchParamsToObject(new URLSearchParams(qs)));

const errorOf = (fn: () => unknown): ApiError => {
  try {
    fn();
  } catch (err) {
    if (err instanceof ApiError) return err;
    throw err;
  }
  throw new Error('expected an ApiError');
};

describe('knowledge query schema', () => {
  it('applies the documented defaults', () => {
    expect(fromQs('')).toEqual({
      status: 'published',
      sort: '-publishedAt',
      page: 1,
      pageSize: 10,
    });
  });

  it('coerces numbers and trims the keyword', () => {
    expect(fromQs('q=%20genome%20&page=2&pageSize=5')).toMatchObject({
      q: 'genome',
      page: 2,
      pageSize: 5,
    });
  });

  it.each([
    ['pageSize=51', 'pageSize'],
    ['pageSize=0', 'pageSize'],
    ['page=0', 'page'],
    ['page=1.5', 'page'],
    ['page=abc', 'page'],
    ['q=a', 'q'],
    [`q=${'x'.repeat(101)}`, 'q'],
    ['foo=bar', 'foo'],
    ['category=not-a-uuid', 'category'],
    ['tag=123', 'tag'],
    ['status=deleted', 'status'],
    ['sort=-summary', 'sort'],
    ['accessLevel=secret', 'accessLevel'],
    ['page=1&page=2', 'page'],
  ])('[AC-S07-05] %s is a 400 with a detail for %s', (qs, field) => {
    const err = errorOf(() => fromQs(qs));
    expect(err.status).toBe(400);
    expect(err.code).toBe('bad_request');
    expect(err.details?.map((d) => d.field)).toContain(field);
  });

  it('[AC-S07-05] reports every invalid field at once', () => {
    const err = errorOf(() => fromQs('pageSize=51&page=0&q=a&foo=bar'));
    expect(err.details?.map((d) => d.field).sort()).toEqual(['foo', 'page', 'pageSize', 'q']);
  });

  it('accepts every documented sort value', () => {
    for (const sort of ['-publishedAt', 'publishedAt', 'title', '-title', '-updatedAt']) {
      expect(fromQs(`sort=${sort}`).sort).toBe(sort);
    }
  });
});

describe('parseId', () => {
  it('accepts a UUID and rejects anything else with 400', () => {
    expect(parseId('9f4e84d5-abc3-5627-abdb-93035867dbcb')).toBe(
      '9f4e84d5-abc3-5627-abdb-93035867dbcb',
    );
    expect(errorOf(() => parseId('../../etc/passwd')).status).toBe(400);
  });
});
