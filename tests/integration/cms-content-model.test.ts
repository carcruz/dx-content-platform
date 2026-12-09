import { describe, expect, it } from 'vitest';
import { jsonapi } from '../support/http.js';
import { sample } from '../support/seed.js';
import { cmsGet, createTestItem, drush, patchItem } from './cms-support.js';

// Spec S03: docs/specs/S03-content-model.md
describe('S03 Knowledge Content model', () => {
  it('[AC-S03-01] fields exist with the specified types and required flags', () => {
    const fields = JSON.parse(
      drush(
        'php:eval',
        `$defs = \\Drupal::service('entity_field.manager')->getFieldDefinitions('node', 'knowledge_content');
         $out = [];
         foreach ($defs as $name => $d) {
           $out[$name] = ['type' => $d->getType(), 'required' => $d->isRequired(),
             'cardinality' => $d->getFieldStorageDefinition()->getCardinality(),
             'settings' => $d->getSettings()];
         }
         echo json_encode($out);`,
      ),
    ) as Record<
      string,
      { type: string; required: boolean; cardinality: number; settings: Record<string, unknown> }
    >;
    const expected: [string, string, boolean][] = [
      ['title', 'string', true],
      ['field_summary', 'text_long', true],
      ['body', 'text_with_summary', true],
      ['field_featured_image', 'image', false],
      ['field_category', 'entity_reference', true],
      ['field_tags', 'entity_reference', false],
      ['field_content_owner', 'string', true],
      ['field_published_date', 'datetime', true],
      ['changed', 'changed', false],
      ['field_supporting_document', 'file', false],
      ['field_access_level', 'list_string', true],
      ['moderation_state', 'string', false],
    ];
    for (const [name, type, required] of expected) {
      expect(fields[name], name).toBeDefined();
      expect(fields[name]?.type, name).toBe(type);
      expect(fields[name]?.required, name).toBe(required);
    }
    expect(fields.field_category?.cardinality).toBe(1);
    expect(fields.field_tags?.cardinality).toBe(-1);
    expect(fields.field_featured_image?.settings).toMatchObject({
      uri_scheme: 'public',
      file_directory: 'knowledge/images',
      alt_field_required: true,
      max_filesize: '5 MB',
    });
    expect(fields.field_supporting_document?.settings).toMatchObject({
      uri_scheme: 'private',
      file_directory: 'knowledge/docs',
      file_extensions: 'pdf',
      max_filesize: '10 MB',
    });
    expect(fields.field_published_date?.settings).toMatchObject({ datetime_type: 'date' });
  });

  it('[AC-S03-03] a new node defaults to draft with access level public', async () => {
    const item = await createTestItem();
    expect(item.attributes.moderation_state).toBe('draft');
    expect(item.attributes.status).toBe(false);
    expect(item.attributes.field_access_level).toBe('public');
  });

  it('[AC-S03-04] publish sets the node published; unpublish returns it to draft', async () => {
    const item = await createTestItem();
    const published = await patchItem(item.id, { moderation_state: 'published' });
    expect(published.attributes.status).toBe(true);
    expect(published.attributes.moderation_state).toBe('published');
    const unpublished = await patchItem(item.id, { moderation_state: 'draft' });
    expect(unpublished.attributes.status).toBe(false);
    expect(unpublished.attributes.moderation_state).toBe('draft');
  });

  it('[AC-S03-05] supporting documents live on private:// and are denied to anonymous', async () => {
    const rp = sample('restricted', 'published');
    expect(rp.supportingDocument).not.toBeNull();
    const uri = drush(
      'php:eval',
      `$n = \\Drupal::service('entity.repository')->loadEntityByUuid('node', '${rp.uuid}');
       echo $n->get('field_supporting_document')->entity->getFileUri();`,
    ).trim();
    expect(uri).toMatch(/^private:\/\/knowledge\/docs\/.+\.pdf$/);
    const res = await cmsGet(uri.replace('private://', '/system/files/'));
    expect(res.status).toBe(403);
  });

  it('[AC-S03-06] changed updates on every save', async () => {
    const item = await createTestItem();
    await new Promise((r) => setTimeout(r, 1100));
    const saved = await patchItem(item.id, { field_content_owner: 'Another Team' });
    expect(Date.parse(saved.attributes.changed)).toBeGreaterThan(
      Date.parse(item.attributes.changed),
    );
  });

  it('[AC-S03-08] JSON:API exposes only the resource types consumers need', async () => {
    const index = await jsonapi<{ links: Record<string, unknown> }>('');
    expect(index.status).toBe(200);
    const types = Object.keys(index.body.links)
      .filter((k) => k !== 'self')
      .sort();
    expect(types).toEqual(
      [
        'file--file',
        'node--knowledge_content',
        'taxonomy_term--category',
        'taxonomy_term--tags',
        'user--user',
      ].sort(),
    );
    for (const hidden of [
      '/consumer/consumer',
      '/user_role/user_role',
      '/oauth2_token/access_token',
    ]) {
      expect((await jsonapi(hidden, { as: 'editor' })).status, hidden).toBe(404);
    }
  });

  it('[AC-S03-08] user e-mail addresses are not exposed', async () => {
    const res = await jsonapi<{ data: { attributes: Record<string, unknown> }[] }>('/user/user', {
      as: 'anonymous',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/@example\.com/);
  });
});
