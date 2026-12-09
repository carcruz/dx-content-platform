import { describe, expect, it } from 'vitest';
import { drupalToken, jsonapi } from '../support/http.js';
import { seed } from '../support/seed.js';
import { cmsGet, drush } from './cms-support.js';

// Spec S04: docs/specs/S04-roles-users-seed.md
describe('S04 roles, users and seed data', () => {
  it('[AC-S04-01] exactly admin, editor and reader exist with their roles', () => {
    const users = JSON.parse(
      drush(
        'php:eval',
        `$out = [];
         foreach (\\Drupal\\user\\Entity\\User::loadMultiple() as $u) {
           if ($u->id() == 0) { continue; }
           $out[$u->getAccountName()] = array_values(array_diff($u->getRoles(), ['authenticated']));
         }
         echo json_encode($out);`,
      ),
    ) as Record<string, string[]>;
    expect(users).toEqual({ admin: ['administrator'], editor: ['editor'], reader: ['reader'] });
  });

  it('[AC-S04-01] each user can log in with the .env password', async () => {
    for (const role of ['admin', 'editor', 'reader'] as const) {
      expect(await drupalToken(role)).toMatch(/^ey/);
    }
  });

  it('[AC-S04-02] the 24 fixture items exist with their UUIDs, states and access levels', () => {
    const actual = JSON.parse(
      drush(
        'php:eval',
        `$out = [];
         $nodes = \\Drupal::entityTypeManager()->getStorage('node')->loadByProperties(['type' => 'knowledge_content']);
         foreach ($nodes as $n) {
           $out[$n->uuid()] = [$n->get('moderation_state')->value, $n->get('field_access_level')->value, $n->label()];
         }
         echo json_encode($out);`,
      ),
    ) as Record<string, [string, string, string]>;
    for (const item of seed.items) {
      expect(actual[item.uuid], item.key).toEqual([item.status, item.accessLevel, item.title]);
    }
  });

  it('[AC-S04-03] running the seed again creates no duplicates', () => {
    const count = () =>
      drush('sql:query', "SELECT COUNT(*) FROM node WHERE type = 'knowledge_content'").trim();
    const before = count();
    const out = drush('php:script', 'scripts/seed/seed.php');
    expect(out).toMatch(new RegExp(`0 items created, ${seed.items.length} already present`));
    expect(count()).toBe(before);
    const terms = drush(
      'sql:query',
      "SELECT COUNT(*) FROM taxonomy_term_field_data WHERE vid = 'category'",
    ).trim();
    expect(Number(terms)).toBe(seed.categories.length);
  });

  it('[AC-S04-04] the editor cannot open admin configuration, people or structure', async () => {
    const token = await drupalToken('editor');
    for (const path of ['/admin/config', '/admin/people', '/admin/structure']) {
      expect((await cmsGet(path, token)).status, path).toBe(403);
    }
  });

  it('[AC-S04-05] the reader cannot open the node add form', async () => {
    const token = await drupalToken('reader');
    expect((await cmsGet('/node/add/knowledge_content', token)).status).toBe(403);
  });

  it('[AC-S04-06] every category has at least one public published item', async () => {
    for (const category of seed.categories) {
      const res = await jsonapi<{ data: { id: string }[] }>(
        `/node/knowledge_content?filter[field_category.id]=${category.uuid}`,
      );
      expect(res.status).toBe(200);
      const publicPublished = seed.items
        .filter((i) => i.category === category.name)
        .filter((i) => i.accessLevel === 'public' && i.status === 'published')
        .map((i) => i.uuid);
      expect(publicPublished.length, category.name).toBeGreaterThan(0);
      expect(res.body.data.map((d) => d.id)).toEqual(expect.arrayContaining(publicPublished));
    }
  });
});
