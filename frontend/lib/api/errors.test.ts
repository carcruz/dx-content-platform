// @vitest-environment node
import { describe, expect, it } from 'vitest';
import forbidden from './__fixtures__/error-403.json';
import forbiddenRestricted from './__fixtures__/error-403-restricted.json';
import { ApiError, forbiddenOnItem, fromUpstream, toApiError, UpstreamError } from './errors';

describe('Drupal -> API error mapping', () => {
  it.each([
    [401, 401, 'authentication_required'],
    [403, 403, 'forbidden'],
    [404, 404, 'not_found'],
    [500, 503, 'upstream_unavailable'],
    [502, 503, 'upstream_unavailable'],
    [400, 500, 'internal_error'],
  ])('maps CMS %i to %i %s', (upstream, status, code) => {
    const err = fromUpstream(new UpstreamError(upstream, null));
    expect([err.status, err.code]).toEqual([status, code]);
  });

  it('[AC-S07-07] anonymous + published restricted item (marked by knowledge_access) -> 401', () => {
    const err = forbiddenOnItem(new UpstreamError(403, forbiddenRestricted), true);
    expect([err.status, err.code]).toEqual([401, 'authentication_required']);
  });

  it('[AC-S07-07] anonymous + unmarked 403 (a draft) -> 404, so drafts stay hidden', () => {
    const err = forbiddenOnItem(new UpstreamError(403, forbidden), true);
    expect([err.status, err.code]).toEqual([404, 'not_found']);
  });

  it('[AC-S07-07] signed-in caller + any 403 -> 404', () => {
    const err = forbiddenOnItem(new UpstreamError(403, forbiddenRestricted), false);
    expect(err.status).toBe(404);
  });

  it('turns unknown exceptions into 500 internal_error without leaking the message', () => {
    const err = toApiError(new Error('SQLSTATE secret'));
    expect(err.toBody()).toEqual({
      error: { status: 500, code: 'internal_error', message: 'Unexpected error.' },
    });
  });

  it('serialises details only when present', () => {
    expect(new ApiError(404, 'not_found', 'x').toBody().error).not.toHaveProperty('details');
  });
});
