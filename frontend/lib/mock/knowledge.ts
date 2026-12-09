// In-memory stand-in for the content API (@/lib/api/knowledge), used when API_MOCK=1.
// Same signatures and the same visibility rules as spec S07 / the S05 access matrix,
// served from a copy of the seed fixture (seed.json, kept identical to
// cms/scripts/seed/content.json by knowledge.test.ts). The JSON is imported, not read
// from disk, so it is bundled into the standalone image.
import { ApiError, type ErrorDetail } from '@/lib/api/errors';
import type {
  Auth,
  Image,
  KnowledgeDetail,
  KnowledgeList,
  KnowledgeQuery,
  KnowledgeSort,
  KnowledgeSummary,
  Term,
} from '@/lib/api/types';
import seed from './seed.json';

type SeedItem = (typeof seed.items)[number];
type Role = 'anonymous' | 'reader' | 'editor';

const SORTS: KnowledgeSort[] = ['-publishedAt', 'publishedAt', 'title', '-title', '-updatedAt'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Mock auth: anonymous, or a bearer token whose value names the role ("editor", else reader). */
const roleOf = (auth: Auth): Role =>
  auth.kind === 'anonymous' ? 'anonymous' : auth.token === 'editor' ? 'editor' : 'reader';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const categories: Term[] = seed.categories.map((c) => ({ id: c.uuid, name: c.name }));
const categoryByName = new Map(categories.map((c) => [c.name, c]));
const tagTerm = (name: string): Term => ({ id: `tag-${slug(name)}`, name });

const PALETTE: Record<string, [string, string]> = {
  Research: ['#0a5032', '#18974c'],
  News: ['#193f90', '#3b6fb6'],
  Events: ['#563d82', '#734595'],
  Policy: ['#373a36', '#707372'],
  Guidance: ['#007b53', '#6cc24a'],
  Reports: ['#a6093d', '#d41645'],
};

/** A generated SVG placeholder; real images come from the CMS (S03/S04). */
function placeholderImage(item: SeedItem): Image | null {
  if (!item.featuredImage) return null;
  const [dark, light] = PALETTE[item.category] ?? ['#373a36', '#707372'];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${dark}"/><stop offset="1" stop-color="${light}"/></linearGradient></defs>` +
    `<rect width="1200" height="630" fill="url(#g)"/>` +
    `<g fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="6">` +
    `<circle cx="960" cy="140" r="220"/><circle cx="1040" cy="520" r="140"/><circle cx="180" cy="560" r="260"/></g>` +
    `</svg>`;
  return {
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    alt: item.featuredImage.alt,
    width: 1200,
    height: 630,
  };
}

function toSummary(item: SeedItem): KnowledgeSummary {
  return {
    id: item.uuid,
    title: item.title,
    summary: item.summary,
    category: categoryByName.get(item.category) ?? { id: '', name: item.category },
    contentOwner: item.contentOwner,
    publishedAt: item.publishedDate,
    updatedAt: `${item.publishedDate}T09:30:00Z`,
    accessLevel: item.accessLevel as KnowledgeSummary['accessLevel'],
    status: item.status as KnowledgeSummary['status'],
    featuredImage: placeholderImage(item),
  };
}

function toDetail(item: SeedItem): KnowledgeDetail {
  const doc = item.supportingDocument;
  return {
    ...toSummary(item),
    body: item.body,
    tags: item.tags.map(tagTerm),
    supportingDocument: doc
      ? {
          url: `/api/v1/files/${item.uuid}`,
          filename: doc.file.split('/').pop() ?? 'document.pdf',
          sizeBytes: 48_213,
        }
      : null,
  };
}

const canSee = (item: SeedItem, role: Role): boolean =>
  (item.status === 'published' || role === 'editor') &&
  (item.accessLevel === 'public' || role !== 'anonymous');

function validate(query: KnowledgeQuery): void {
  const details: ErrorDetail[] = [];
  if (query.q !== undefined && (query.q.length < 2 || query.q.length > 100))
    details.push({ field: 'q', message: 'Must be between 2 and 100 characters' });
  if (query.page !== undefined && (!Number.isInteger(query.page) || query.page < 1))
    details.push({ field: 'page', message: 'Must be an integer of at least 1' });
  if (
    query.pageSize !== undefined &&
    (!Number.isInteger(query.pageSize) || query.pageSize < 1 || query.pageSize > 50)
  )
    details.push({ field: 'pageSize', message: 'Must be an integer between 1 and 50' });
  if (query.sort !== undefined && !SORTS.includes(query.sort))
    details.push({ field: 'sort', message: `Must be one of ${SORTS.join(', ')}` });
  if (query.category !== undefined && !UUID.test(query.category))
    details.push({ field: 'category', message: 'Must be a UUID' });
  if (details.length) throw new ApiError(400, 'bad_request', 'Invalid query parameters', details);
  if (query.category !== undefined && !categories.some((c) => c.id === query.category))
    throw new ApiError(422, 'validation_failed', 'Unknown category', [
      { field: 'category', message: 'No category with this id' },
    ]);
}

const comparators: Record<KnowledgeSort, (a: SeedItem, b: SeedItem) => number> = {
  '-publishedAt': (a, b) => b.publishedDate.localeCompare(a.publishedDate),
  publishedAt: (a, b) => a.publishedDate.localeCompare(b.publishedDate),
  title: (a, b) => a.title.localeCompare(b.title),
  '-title': (a, b) => b.title.localeCompare(a.title),
  '-updatedAt': (a, b) => b.publishedDate.localeCompare(a.publishedDate),
};

function selfLink(query: KnowledgeQuery, page: number): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, page })) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return `/api/v1/knowledge?${params}`;
}

export async function listKnowledge(query: KnowledgeQuery, auth: Auth): Promise<KnowledgeList> {
  validate(query);
  const role = roleOf(auth);
  const status = query.status ?? 'published';
  if (status !== 'published' && role !== 'editor')
    throw new ApiError(403, 'forbidden', 'Only editors can list drafts');

  const q = query.q?.toLowerCase();
  const matches = seed.items
    .filter((i) => canSee(i, role))
    .filter((i) => status === 'any' || i.status === status)
    .filter((i) => !q || `${i.title} ${i.summary}`.toLowerCase().includes(q))
    .filter((i) => !query.category || categoryByName.get(i.category)?.id === query.category)
    .filter((i) => !query.tag || i.tags.some((t) => tagTerm(t).id === query.tag))
    .filter((i) => !query.accessLevel || i.accessLevel === query.accessLevel)
    .sort(comparators[query.sort ?? '-publishedAt']);

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 10;
  const totalPages = Math.ceil(matches.length / pageSize);
  return {
    data: matches.slice((page - 1) * pageSize, page * pageSize).map(toSummary),
    meta: { total: matches.length, page, pageSize, totalPages },
    links: {
      self: selfLink(query, page),
      next: page < totalPages ? selfLink(query, page + 1) : null,
      prev: page > 1 ? selfLink(query, page - 1) : null,
    },
  };
}

export async function getKnowledge(id: string, auth: Auth): Promise<KnowledgeDetail> {
  const item = seed.items.find((i) => i.uuid === id);
  const role = roleOf(auth);
  // D15: drafts are 404 for non-editors; restricted items are 401 for anonymous users.
  if (!item || (item.status === 'draft' && role !== 'editor'))
    throw new ApiError(404, 'not_found', 'Content not found');
  if (item.accessLevel === 'restricted' && role === 'anonymous')
    throw new ApiError(401, 'authentication_required', 'Sign in to view this content');
  return toDetail(item);
}

export async function listCategories(): Promise<Term[]> {
  return [...categories].sort((a, b) => a.name.localeCompare(b.name));
}

export async function listTags(): Promise<Term[]> {
  const names = [...new Set(seed.items.flatMap((i) => i.tags))].sort();
  return names.map(tagTerm);
}
