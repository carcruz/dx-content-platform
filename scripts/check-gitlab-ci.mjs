#!/usr/bin/env node
// Offline structural check of .gitlab-ci.yml (spec S12, AC-S12-04 partial).
// There is no GitLab project, so the official CI Lint API cannot be used. This catches
// the mistakes a reviewer would hit first: YAML syntax, missing include files, unknown
// `extends` templates, unknown stages, `needs` on jobs that do not exist, unpinned images.
// Usage: node scripts/check-gitlab-ci.mjs   (needs `npm ci --prefix tests` for `yaml`)
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { parse } = createRequire(path.join(root, 'tests/package.json'))('yaml');

const errors = [];
const load = (rel) => {
  const file = path.join(root, rel);
  if (!existsSync(file)) {
    errors.push(`include not found: ${rel}`);
    return {};
  }
  try {
    return parse(readFileSync(file, 'utf8')) ?? {};
  } catch (e) {
    errors.push(`${rel}: ${e.message}`);
    return {};
  }
};

const RESERVED = new Set(['stages', 'workflow', 'variables', 'default', 'include', 'image', 'services', 'cache', 'before_script', 'after_script']);
const main = load('.gitlab-ci.yml');
const config = { ...main };
for (const inc of [main.include ?? []].flat()) {
  const rel = typeof inc === 'string' ? inc : inc.local;
  if (!rel) {
    errors.push(`only local includes are supported here: ${JSON.stringify(inc)}`);
    continue;
  }
  for (const [k, v] of Object.entries(load(rel.replace(/^\//, '')))) {
    if (k in config && !RESERVED.has(k)) errors.push(`duplicate key ${k} in ${rel}`);
    config[k] = v;
  }
}

const stages = new Set(main.stages ?? []);
const all = Object.entries(config).filter(([k]) => !RESERVED.has(k));
const templates = new Map(all.filter(([k]) => k.startsWith('.')));
const jobs = new Map(all.filter(([k]) => !k.startsWith('.')));

// Resolve `extends` (deep merge of maps, child wins), like GitLab does.
const merge = (a, b) => {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) || Array.isArray(b)) return b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in a ? merge(a[k], v) : v;
  return out;
};
const resolve = (name, def, depth = 0) => {
  if (depth > 10) {
    errors.push(`${name}: extends nested too deep`);
    return def;
  }
  let base = {};
  for (const parent of [def.extends ?? []].flat()) {
    const tpl = templates.get(parent) ?? jobs.get(parent);
    if (!tpl) errors.push(`${name}: extends unknown ${parent}`);
    else base = merge(base, resolve(parent, tpl, depth + 1));
  }
  const { extends: _ignored, ...own } = def;
  return merge(base, own);
};

const vars = { ...(main.variables ?? {}) };
const imageRef = (img) => {
  const raw = typeof img === 'string' ? img : img?.name;
  return raw?.replace(/^\$(\w+)$/, (_, v) => vars[v] ?? `$${v}`);
};
const pinned = (ref) => /:v?\d+\.\d+\.\d+/.test(ref);

for (const [name, def] of jobs) {
  const job = resolve(name, def);
  const stage = job.stage ?? 'test';
  if (!stages.has(stage)) errors.push(`${name}: stage "${stage}" is not declared`);
  if (!job.script && !job.trigger) errors.push(`${name}: no script`);
  for (const need of job.needs ?? []) {
    const target = typeof need === 'string' ? need : need.job;
    if (!jobs.has(target)) errors.push(`${name}: needs unknown job ${target}`);
  }
  for (const img of [job.image, ...(job.services ?? [])].filter(Boolean)) {
    const ref = imageRef(img);
    if (!pinned(ref)) errors.push(`${name}: image not pinned to an exact version: ${ref}`);
  }
}
for (const [k, v] of Object.entries(vars)) {
  if (/_IMAGE$/.test(k) && !pinned(v)) errors.push(`variable ${k} is not pinned: ${v}`);
}

if (errors.length) {
  console.error(errors.map((e) => `  ${e}`).join('\n'));
  console.error('GitLab CI check FAILED');
  process.exit(1);
}
console.log(`GitLab CI check OK (${jobs.size} jobs, ${stages.size} stages; structure only, not run on GitLab)`);
