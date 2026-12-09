import type { Role } from '../support/env.js';
import { sample, seed, type SeedItem } from '../support/seed.js';

// The S05 access matrix as data (docs/specs/S05-access-control.md#access-matrix).
// One parametrised test per row lives in access-matrix.test.ts.
//
// Channels:
//   jsonapi -> Drupal JSON:API directly, bearer token (proves enforcement without the BFF)
//   api-v1  -> the BFF (/api/v1), cookie session. Rows stay `it.fails` until S07 lands here.

export type Subject = Extract<Role, 'anonymous' | 'reader' | 'editor'>;
export type Channel = 'jsonapi' | 'api-v1';
export type ItemKey = 'PP' | 'RP' | 'PD' | 'RD';

export const items: Record<ItemKey, SeedItem> = {
  PP: sample('public', 'published'),
  RP: sample('restricted', 'published'),
  PD: sample('public', 'draft'),
  RD: sample('restricted', 'draft'),
};

export const subjects: Subject[] = ['anonymous', 'reader', 'editor'];

// --- Detail ------------------------------------------------------------------
export interface DetailRow {
  channel: Channel;
  subject: Subject;
  item: ItemKey;
  expected: number;
}

const detailTable: Record<Channel, Record<Subject, Record<ItemKey, number>>> = {
  'api-v1': {
    anonymous: { PP: 200, RP: 401, PD: 404, RD: 404 },
    reader: { PP: 200, RP: 200, PD: 404, RD: 404 },
    editor: { PP: 200, RP: 200, PD: 200, RD: 200 },
  },
  jsonapi: {
    anonymous: { PP: 200, RP: 403, PD: 403, RD: 403 },
    reader: { PP: 200, RP: 200, PD: 403, RD: 403 },
    editor: { PP: 200, RP: 200, PD: 200, RD: 200 },
  },
};

export const detailRows: DetailRow[] = (Object.keys(detailTable) as Channel[]).flatMap((channel) =>
  subjects.flatMap((subject) =>
    (Object.keys(items) as ItemKey[]).map((item) => ({
      channel,
      subject,
      item,
      expected: detailTable[channel][subject][item],
    })),
  ),
);

// --- Collections (checked by UUID membership, restricted to seeded items) ----
const uuids = (pred: (i: SeedItem) => boolean): string[] =>
  seed.items
    .filter(pred)
    .map((i) => i.uuid)
    .sort();
const PP = (i: SeedItem) => i.accessLevel === 'public' && i.status === 'published';
const RP = (i: SeedItem) => i.accessLevel === 'restricted' && i.status === 'published';

export interface CollectionRow {
  channel: Channel;
  subject: Subject;
  /** api-v1 only: the `status` query parameter. */
  status?: 'any';
  /** Expected seeded UUIDs, or an HTTP status when the request is refused. */
  expected: string[] | number;
}

export const collectionRows: CollectionRow[] = [
  { channel: 'api-v1', subject: 'anonymous', expected: uuids(PP) },
  { channel: 'api-v1', subject: 'reader', expected: uuids((i) => PP(i) || RP(i)) },
  { channel: 'api-v1', subject: 'editor', expected: uuids((i) => PP(i) || RP(i)) },
  { channel: 'api-v1', subject: 'anonymous', status: 'any', expected: 403 },
  { channel: 'api-v1', subject: 'reader', status: 'any', expected: 403 },
  { channel: 'api-v1', subject: 'editor', status: 'any', expected: uuids(() => true) },
  { channel: 'jsonapi', subject: 'anonymous', expected: uuids(PP) },
  { channel: 'jsonapi', subject: 'reader', expected: uuids((i) => PP(i) || RP(i)) },
  { channel: 'jsonapi', subject: 'editor', expected: uuids(() => true) },
];

// --- Search leakage ----------------------------------------------------------
export const searchRows: { channel: Channel; subject: Subject; expected: number }[] = [
  { channel: 'api-v1', subject: 'anonymous', expected: seed.searchFixtures.expected.anonymous },
  { channel: 'api-v1', subject: 'reader', expected: seed.searchFixtures.expected.reader },
  { channel: 'jsonapi', subject: 'anonymous', expected: seed.searchFixtures.expected.anonymous },
  { channel: 'jsonapi', subject: 'reader', expected: seed.searchFixtures.expected.reader },
  { channel: 'jsonapi', subject: 'editor', expected: seed.searchFixtures.expected.editorAny },
];

// --- Files: the restricted published item's PDF ------------------------------
export const fileRows: { channel: Channel; subject: Subject; expected: number }[] = [
  { channel: 'jsonapi', subject: 'anonymous', expected: 403 },
  { channel: 'jsonapi', subject: 'reader', expected: 200 },
  { channel: 'api-v1', subject: 'anonymous', expected: 401 },
  { channel: 'api-v1', subject: 'reader', expected: 200 },
];

/** The restricted published seed item that has a PDF (files matrix). */
export const restrictedWithPdf: SeedItem = (() => {
  const item = seed.items.find((i) => RP(i) && i.supportingDocument !== null);
  if (!item) throw new Error('No restricted published seed item with a PDF');
  return item;
})();
