import { describe, expect, it } from 'vitest';
import { assertMatchesContract } from '../support/contract.js';
import { api } from '../support/http.js';
import { sample } from '../support/seed.js';

// AC-S07-08: every /api/v1 read response, success and error, matches docs/openapi.yaml.
// `it.fails` = needs the real Drupal from the CMS lane; flip to `it` once it is merged.
// The 503 case is checked in tests/integration/api-read.test.ts (it stops the cms).

const check = async (operationId: string, path: string, expected: number) => {
  const res = await api(path);
  expect(res.status, path).toBe(expected);
  assertMatchesContract(operationId, res.status, res.body);
};

describe('S07 contract', () => {
  it('[AC-S07-08] 400 responses of GET /knowledge match the contract', async () => {
    for (const qs of ['pageSize=51', 'page=0', 'q=a', 'foo=bar', 'sort=nope']) {
      await check('listKnowledge', `/knowledge?${qs}`, 400);
    }
  });

  it('[AC-S07-08] 403 for status=any as anonymous matches the contract', async () => {
    await check('listKnowledge', '/knowledge?status=any', 403);
  });

  it('[AC-S07-08] 400 for a malformed id matches the contract', async () => {
    await check('getKnowledge', '/knowledge/not-a-uuid', 400);
  });

  it.fails('[AC-S07-08] list, search and filter 200s match the contract', async () => {
    await check('listKnowledge', '/knowledge', 200);
    await check('listKnowledge', '/knowledge?q=genome&sort=title&pageSize=5', 200);
    await check('listKnowledge', '/knowledge?page=999', 200);
  });

  it.fails('[AC-S07-08] 422 for an unknown category matches the contract', async () => {
    await check('listKnowledge', '/knowledge?category=00000000-0000-4000-8000-000000000000', 422);
  });

  it.fails('[AC-S07-08] detail 200, 401 and 404 match the contract', async () => {
    await check('getKnowledge', `/knowledge/${sample('public', 'published').uuid}`, 200);
    await check('getKnowledge', `/knowledge/${sample('restricted', 'published').uuid}`, 401);
    await check('getKnowledge', `/knowledge/${sample('public', 'draft').uuid}`, 404);
    await check('getKnowledge', '/knowledge/00000000-0000-4000-8000-000000000000', 404);
  });

  it.fails('[AC-S07-08] categories and tags match the contract', async () => {
    await check('listCategories', '/categories', 200);
    await check('listTags', '/tags', 200);
  });
});
