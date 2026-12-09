// In-process content API used by pages (S09) and /api/v1 route handlers (S07).
// The signatures are a contract with the Frontend lane: do not change them.
// Every function throws ApiError for error outcomes (see docs/specs/S05 matrix).
import { isEditor, rolesFor } from './auth';
import { cmsPublicUrl } from './config';
import { jsonApiGet } from './drupal';
import {
  ApiError,
  forbiddenOnItem,
  notFound,
  toApiError,
  upstreamUnavailable,
  UpstreamError,
} from './errors';
import type { KnowledgeNode, TermResource } from './jsonapi';
import { indexIncluded, mapDetail, mapSummary, mapTerm } from './mappers';
import { parseId, parseKnowledgeQuery, type ParsedKnowledgeQuery } from './schemas';
import type { Auth, KnowledgeDetail, KnowledgeList, KnowledgeQuery, Term } from './types';

const NODES = '/jsonapi/node/knowledge_content';

/**
 * GET a JSON:API collection. A collection route always exists in a correctly installed
 * CMS, so a 404 there means the CMS is not (yet) usable: 503, not "content not found".
 */
async function collection<D>(path: string, auth?: Auth) {
  try {
    return await jsonApiGet<D>(path, auth);
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 404) throw upstreamUnavailable();
    throw err;
  }
}

/** The public functions below only ever reject with ApiError (pages rely on it). */
async function asApiError<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    throw toApiError(err);
  }
}
const MAX_JSONAPI_PAGE = 50;

// Secondary sort on the node id keeps pagination stable when the primary key ties.
const SORT_MAP: Record<ParsedKnowledgeQuery['sort'], string> = {
  '-publishedAt': '-field_published_date,-drupal_internal__nid',
  publishedAt: 'field_published_date,drupal_internal__nid',
  title: 'title,drupal_internal__nid',
  '-title': '-title,-drupal_internal__nid',
  '-updatedAt': '-changed,-drupal_internal__nid',
};

const LIST_FIELDS = [
  'title',
  'status',
  'moderation_state',
  'changed',
  'field_summary',
  'field_category',
  'field_content_owner',
  'field_published_date',
  'field_access_level',
  'field_featured_image',
].join(',');

/** JSON:API filters for a validated query (D7: CONTAINS on title OR summary). */
export function listFilters(q: ParsedKnowledgeQuery): URLSearchParams {
  const p = new URLSearchParams();
  if (q.status === 'published') p.set('filter[status]', '1');
  if (q.status === 'draft') p.set('filter[status]', '0');
  if (q.accessLevel) p.set('filter[field_access_level]', q.accessLevel);
  if (q.category) p.set('filter[field_category.id]', q.category);
  if (q.tag) p.set('filter[field_tags.id]', q.tag);
  if (q.q) {
    p.set('filter[kw][group][conjunction]', 'OR');
    for (const [name, path] of [
      ['kw_title', 'title'],
      ['kw_summary', 'field_summary.value'],
    ]) {
      p.set(`filter[${name}][condition][path]`, path);
      p.set(`filter[${name}][condition][operator]`, 'CONTAINS');
      p.set(`filter[${name}][condition][value]`, q.q);
      p.set(`filter[${name}][condition][memberOf]`, 'kw');
    }
  }
  return p;
}

/** Public /api/v1 link for a page of this query; only non-default params are kept. */
export function listLink(q: ParsedKnowledgeQuery, page: number): string {
  const p = new URLSearchParams();
  if (q.q) p.set('q', q.q);
  if (q.category) p.set('category', q.category);
  if (q.tag) p.set('tag', q.tag);
  if (q.accessLevel) p.set('accessLevel', q.accessLevel);
  if (q.status !== 'published') p.set('status', q.status);
  if (q.sort !== '-publishedAt') p.set('sort', q.sort);
  if (page !== 1) p.set('page', String(page));
  if (q.pageSize !== 10) p.set('pageSize', String(q.pageSize));
  const qs = p.toString();
  return `/api/v1/knowledge${qs ? `?${qs}` : ''}`;
}

/**
 * Core JSON:API has no total count. When the requested page is the last one the total
 * follows from it; otherwise it is counted with an id-only walk (one request per 50 items).
 * Replaced by `meta.count` automatically if the CMS ever provides one.
 */
async function countMatching(filters: URLSearchParams, auth: Auth): Promise<number> {
  let total = 0;
  for (let offset = 0; ; offset += MAX_JSONAPI_PAGE) {
    const p = new URLSearchParams(filters);
    p.set('fields[node--knowledge_content]', 'drupal_internal__nid');
    p.set('page[offset]', String(offset));
    p.set('page[limit]', String(MAX_JSONAPI_PAGE));
    const doc = await collection<KnowledgeNode[]>(`${NODES}?${p}`, auth);
    total += doc.data.length;
    if (!doc.links?.next || doc.data.length === 0) return total;
  }
}

async function assertCategoryExists(id: string): Promise<void> {
  try {
    await jsonApiGet(`/jsonapi/taxonomy_term/category/${id}?fields[taxonomy_term--category]=name`);
  } catch (err) {
    if (err instanceof UpstreamError && (err.status === 404 || err.status === 403)) {
      throw new ApiError(422, 'validation_failed', 'Unknown category', [
        { field: 'category', message: 'No category with this id' },
      ]);
    }
    throw err;
  }
}

export function listKnowledge(query: KnowledgeQuery, auth: Auth): Promise<KnowledgeList> {
  return asApiError(() => list(query, auth));
}

async function list(query: KnowledgeQuery, auth: Auth): Promise<KnowledgeList> {
  const q = parseKnowledgeQuery(query);
  if (q.status !== 'published' && !isEditor(await rolesFor(auth))) {
    throw new ApiError(403, 'forbidden', 'Only editors can list unpublished content', [
      { field: 'status', message: 'Requires the editor role' },
    ]);
  }

  const filters = listFilters(q);
  const p = new URLSearchParams(filters);
  p.set('include', 'field_category,field_featured_image');
  p.set('fields[node--knowledge_content]', LIST_FIELDS);
  p.set('fields[taxonomy_term--category]', 'name');
  p.set('fields[file--file]', 'uri');
  p.set('sort', SORT_MAP[q.sort]);
  const offset = (q.page - 1) * q.pageSize;
  p.set('page[offset]', String(offset));
  p.set('page[limit]', String(q.pageSize));

  const [doc] = await Promise.all([
    collection<KnowledgeNode[]>(`${NODES}?${p}`, auth),
    q.category ? assertCategoryExists(q.category) : undefined,
  ]);

  const count = Number(doc.meta?.count);
  const total = Number.isFinite(count)
    ? count
    : !doc.links?.next && (doc.data.length > 0 || offset === 0)
      ? offset + doc.data.length
      : await countMatching(filters, auth);

  const index = indexIncluded(doc.included);
  const opts = { cmsPublicUrl: cmsPublicUrl() };
  const totalPages = Math.ceil(total / q.pageSize);
  return {
    data: doc.data.map((node) => mapSummary(node, index, opts)),
    meta: { total, page: q.page, pageSize: q.pageSize, totalPages },
    links: {
      self: listLink(q, q.page),
      next: q.page < totalPages ? listLink(q, q.page + 1) : null,
      prev: q.page > 1 ? listLink(q, Math.min(q.page - 1, Math.max(totalPages, 1))) : null,
    },
  };
}

export function getKnowledge(id: string, auth: Auth): Promise<KnowledgeDetail> {
  return asApiError(() => get(id, auth));
}

async function get(id: string, auth: Auth): Promise<KnowledgeDetail> {
  const uuid = parseId(id);
  const include = 'field_category,field_tags,field_featured_image,field_supporting_document';
  try {
    const doc = await jsonApiGet<KnowledgeNode>(`${NODES}/${uuid}?include=${include}`, auth);
    return mapDetail(doc.data, indexIncluded(doc.included), { cmsPublicUrl: cmsPublicUrl() });
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 403) {
      throw forbiddenOnItem(err, auth.kind === 'anonymous');
    }
    if (err instanceof UpstreamError && err.status === 404) throw notFound();
    throw err;
  }
}

async function listTerms(vocabulary: 'category' | 'tags'): Promise<Term[]> {
  const type = `taxonomy_term--${vocabulary}`;
  const terms: Term[] = [];
  for (let offset = 0; ; offset += MAX_JSONAPI_PAGE) {
    const p = new URLSearchParams({
      [`fields[${type}]`]: 'name',
      sort: 'name',
      'page[offset]': String(offset),
      'page[limit]': String(MAX_JSONAPI_PAGE),
    });
    const doc = await collection<TermResource[]>(`/jsonapi/taxonomy_term/${vocabulary}?${p}`);
    terms.push(...doc.data.map(mapTerm));
    if (!doc.links?.next || doc.data.length === 0) return terms;
  }
}

/** Taxonomies are public: fetched anonymously whatever the caller. */
export function listCategories(): Promise<Term[]> {
  return asApiError(() => listTerms('category'));
}

export function listTags(): Promise<Term[]> {
  return asApiError(() => listTerms('tags'));
}
