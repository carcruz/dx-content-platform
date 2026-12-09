import { describe, expect, it } from 'vitest';
import { api, drupalToken, jsonapi } from '../support/http.js';
import { seed } from '../support/seed.js';
import {
  collectionRows,
  detailRows,
  fileRows,
  items,
  restrictedWithPdf,
  searchRows,
  type Channel,
  type Subject,
} from './access-matrix.js';
import { cmsGet, createTestItem, drush, patchItem } from './cms-support.js';

// Spec S05: docs/specs/S05-access-control.md
// api-v1 rows run through the BFF, which is not built on this branch yet (S07):
// they are expected to fail until it lands, then must be flipped to `it`.
// api-v1 rows for signed-in subjects need the BFF cookie session (S06, Wave 2).
// Pass no subject to keep every api-v1 row of a group pending.
const itFor = (channel: Channel, subject?: string) =>
  channel === 'api-v1' && subject !== 'anonymous' ? it.fails : it;

const seeded = new Set(seed.items.map((i) => i.uuid));

interface JsonApiPage {
  data: { id: string; attributes: { title: string } }[];
  links: { next?: { href: string } };
}

/** Every page of a JSON:API collection, as the given subject. */
async function jsonapiAll(subject: Subject, query = ''): Promise<string[]> {
  const ids: string[] = [];
  let path: string | null = `/node/knowledge_content?page[limit]=50${query}`;
  while (path) {
    const res: { status: number; body: JsonApiPage } = await jsonapi<JsonApiPage>(path, {
      as: subject,
    });
    expect(res.status).toBe(200);
    ids.push(...res.body.data.map((d) => d.id));
    const next: string | undefined = res.body.links.next?.href;
    path = next ? next.slice(next.indexOf('/jsonapi') + '/jsonapi'.length) : null;
  }
  return ids;
}

/** Every page of the /api/v1 listing, as the given subject. */
async function apiAll(subject: Subject, query = ''): Promise<string[] | number> {
  const ids: string[] = [];
  for (let page = 1; page < 50; page++) {
    const res = await api<{ data: { id: string }[]; meta: { totalPages?: number } }>(
      `/knowledge?pageSize=50&page=${page}${query}`,
      { as: subject },
    );
    if (res.status !== 200) return res.status;
    ids.push(...res.body.data.map((d) => d.id));
    if (res.body.data.length < 50) break;
  }
  return ids;
}

const onlySeeded = (ids: string[]) => ids.filter((id) => seeded.has(id)).sort();

describe('S05 access matrix', () => {
  describe('detail', () => {
    for (const row of detailRows) {
      const { channel, subject, item, expected } = row;
      itFor(channel, subject)(
        `[AC-S05-01] ${channel}: ${subject} gets ${expected} for ${item}`,
        async () => {
          const uuid = items[item].uuid;
          const res =
            channel === 'jsonapi'
              ? await jsonapi(`/node/knowledge_content/${uuid}`, { as: subject })
              : await api(`/knowledge/${uuid}`, { as: subject });
          expect(res.status).toBe(expected);
          // api-v1 answers in its contract shape, so a 404 from a missing route does not pass.
          if (channel === 'api-v1') {
            expect(res.body).toHaveProperty(
              expected === 200 ? 'data.id' : 'error.status',
              expected === 200 ? uuid : expected,
            );
          }
        },
      );
    }

    // Integrator contract with the BFF: a 403 for a restricted item says so;
    // a 403 for a draft does not, so the BFF can map them to 401 and 404.
    it('[AC-S05-01] jsonapi: the 403 for RP mentions "restricted", for drafts it does not', async () => {
      const detail = async (key: 'RP' | 'PD' | 'RD') => {
        const res = await jsonapi<{ errors: { detail: string }[] }>(
          `/node/knowledge_content/${items[key].uuid}`,
          { as: 'anonymous' },
        );
        expect(res.status).toBe(403);
        return res.body.errors.map((e) => e.detail).join(' ');
      };
      expect(await detail('RP')).toMatch(/restricted/i);
      expect(await detail('PD')).not.toMatch(/restricted/i);
      expect(await detail('RD')).not.toMatch(/restricted/i);
    });
  });

  describe('collection', () => {
    for (const { channel, subject, status, expected } of collectionRows) {
      const label = Array.isArray(expected) ? `${expected.length} seeded items` : `${expected}`;
      itFor(channel, subject)(
        `[AC-S05-02] ${channel}${status ? ` status=${status}` : ''}: ${subject} gets ${label}`,
        async () => {
          if (channel === 'jsonapi') {
            expect(onlySeeded(await jsonapiAll(subject))).toEqual(expected);
          } else {
            const got = await apiAll(subject, status ? `&status=${status}` : '');
            expect(typeof got === 'number' ? got : onlySeeded(got)).toEqual(expected);
          }
        },
      );
    }
  });

  describe('search', () => {
    const { keyword } = seed.searchFixtures;
    const draftUuids = new Set(seed.items.filter((i) => i.status === 'draft').map((i) => i.uuid));
    for (const { channel, subject, expected } of searchRows) {
      itFor(channel, subject)(
        `[AC-S05-03] ${channel}: "${keyword}" returns ${expected} items for ${subject}, all openable`,
        async () => {
          let ids: string[];
          if (channel === 'jsonapi') {
            const group =
              `&filter[or][group][conjunction]=OR` +
              `&filter[t][condition][path]=title&filter[t][condition][operator]=CONTAINS` +
              `&filter[t][condition][value]=${keyword}&filter[t][condition][memberOf]=or` +
              `&filter[s][condition][path]=field_summary.value&filter[s][condition][operator]=CONTAINS` +
              `&filter[s][condition][value]=${keyword}&filter[s][condition][memberOf]=or`;
            ids = onlySeeded(await jsonapiAll(subject, group));
          } else {
            const got = await apiAll(subject, `&q=${keyword}`);
            expect(typeof got).not.toBe('number');
            ids = onlySeeded(got as string[]);
            for (const id of ids) expect(draftUuids.has(id), id).toBe(false);
          }
          expect(ids).toHaveLength(expected);
          for (const id of ids) {
            const res =
              channel === 'jsonapi'
                ? await jsonapi(`/node/knowledge_content/${id}`, { as: subject })
                : await api(`/knowledge/${id}`, { as: subject });
            expect(res.status, id).toBe(200);
          }
        },
      );
    }
  });

  describe('files', () => {
    const pdfPath = () =>
      drush(
        'php:eval',
        `$n = \\Drupal::service('entity.repository')->loadEntityByUuid('node', '${restrictedWithPdf.uuid}');
         echo $n->get('field_supporting_document')->entity->getFileUri();`,
      )
        .trim()
        .replace('private://', '/system/files/');

    for (const { channel, subject, expected } of fileRows) {
      itFor(channel)(
        `[AC-S05-04] ${channel}: ${subject} gets ${expected} for RP's PDF`,
        async () => {
          if (channel === 'jsonapi') {
            const token = subject === 'anonymous' ? undefined : await drupalToken(subject);
            const res = await cmsGet(pdfPath(), token);
            expect(res.status).toBe(expected);
            if (expected === 200) expect(res.text.startsWith('%PDF-')).toBe(true);
          } else {
            const detail = await api<{ data: { supportingDocument: { id: string } | null } }>(
              `/knowledge/${restrictedWithPdf.uuid}`,
              { as: 'editor' },
            );
            const fileId = detail.body.data.supportingDocument?.id;
            expect(fileId).toBeTruthy();
            const res = await api(`/files/${fileId}`, { as: subject });
            expect(res.status).toBe(expected);
          }
        },
      );
    }
  });

  describe('changes apply immediately', () => {
    const status = async (id: string, subject: Subject) =>
      (await jsonapi(`/node/knowledge_content/${id}`, { as: subject })).status;

    it('[AC-S05-05] jsonapi: switching restricted <-> public changes access on the next request', async () => {
      const item = await createTestItem({
        moderation_state: 'published',
        field_access_level: 'restricted',
      });
      expect(await status(item.id, 'anonymous')).toBe(403);
      expect(await status(item.id, 'reader')).toBe(200);
      await patchItem(item.id, { field_access_level: 'public' });
      expect(await status(item.id, 'anonymous')).toBe(200);
      await patchItem(item.id, { field_access_level: 'restricted' });
      expect(await status(item.id, 'anonymous')).toBe(403);
    });

    it('[AC-S05-06] jsonapi: unpublishing hides the item from anonymous and readers at once', async () => {
      const item = await createTestItem({ moderation_state: 'published' });
      expect(await status(item.id, 'anonymous')).toBe(200);
      expect(await status(item.id, 'reader')).toBe(200);
      await patchItem(item.id, { moderation_state: 'draft' });
      expect(await status(item.id, 'anonymous')).toBe(403);
      expect(await status(item.id, 'reader')).toBe(403);
      expect(await status(item.id, 'editor')).toBe(200);
      const anonymousList = await jsonapiAll('anonymous', `&filter[id]=${item.id}`);
      expect(anonymousList).toEqual([]);
    });
  });
});
