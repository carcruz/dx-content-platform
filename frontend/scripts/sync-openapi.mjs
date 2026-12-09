// Copies the contract (docs/openapi.yaml, outside the frontend build context) into
// lib/api/openapi.json, which GET /api/v1/openapi.json serves from the standalone image.
// Run after every contract change: `node scripts/sync-openapi.mjs` (from frontend/).
// lib/api/openapi.test.ts fails while the copy is stale.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';
import { parse } from 'yaml';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, '../../docs/openapi.yaml');
const target = path.resolve(here, '../lib/api/openapi.json');

const json = JSON.stringify(parse(readFileSync(source, 'utf8')));
writeFileSync(target, await format(json, { filepath: target }));
console.log(`wrote ${path.relative(process.cwd(), target)}`);
