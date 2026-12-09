// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import served from './openapi.json';

describe('served OpenAPI document', () => {
  it('matches docs/openapi.yaml (run `node scripts/sync-openapi.mjs` if this fails)', () => {
    const source = readFileSync(path.resolve(__dirname, '../../../docs/openapi.yaml'), 'utf8');
    expect(served).toEqual(parse(source));
  });
});
