// Drupal JSON:API -> /api/v1 shapes. Pure functions: everything Drupal-specific
// (field machine names, file URIs, moderation states) stops here.
import { ApiError } from './errors';
import type {
  FileResource,
  FormattedText,
  KnowledgeNode,
  Relationship,
  Resource,
  ResourceIdentifier,
  TermResource,
} from './jsonapi';
import { sanitizeBody } from './sanitize';
import type {
  AccessLevel,
  Document,
  Image,
  KnowledgeDetail,
  KnowledgeSummary,
  Status,
  Term,
} from './types';

export interface MapOptions {
  /** Absolute base for public CMS assets (featured images). */
  cmsPublicUrl: string;
}

/** `included` resources keyed by `type:id`. */
export type IncludedIndex = Map<string, Resource>;

export const indexIncluded = (included: Resource[] = []): IncludedIndex =>
  new Map(included.map((r) => [`${r.type}:${r.id}`, r]));

const one = (rel: Relationship | undefined): ResourceIdentifier | null =>
  rel && rel.data && !Array.isArray(rel.data) ? rel.data : null;

const many = (rel: Relationship | undefined): ResourceIdentifier[] =>
  rel && Array.isArray(rel.data) ? rel.data : [];

const lookup = <R extends Resource>(index: IncludedIndex, ref: ResourceIdentifier) =>
  index.get(`${ref.type}:${ref.id}`) as R | undefined;

const text = (field: FormattedText | string | null | undefined): string =>
  typeof field === 'string' ? field : (field?.value ?? '');

export const mapTerm = (term: TermResource): Term => ({ id: term.id, name: term.attributes.name });

/** Unknown values fail closed: anything not explicitly public is treated as restricted. */
const accessLevelOf = (value: string): AccessLevel =>
  value === 'public' ? 'public' : 'restricted';

/** Content moderation state when present, else the published flag. */
const statusOf = (node: KnowledgeNode): Status => {
  const state = node.attributes.moderation_state;
  if (state === 'published' || state === 'draft') return state;
  return node.attributes.status ? 'published' : 'draft';
};

const malformed = (node: KnowledgeNode, what: string) =>
  new ApiError(500, 'internal_error', `Content ${node.id} is missing ${what}`);

function categoryOf(node: KnowledgeNode, index: IncludedIndex): Term {
  const ref = one(node.relationships?.field_category);
  if (!ref) throw malformed(node, 'a category');
  const term = lookup<TermResource>(index, ref);
  return { id: ref.id, name: term?.attributes.name ?? '' };
}

function imageOf(node: KnowledgeNode, index: IncludedIndex, opts: MapOptions): Image | null {
  const ref = one(node.relationships?.field_featured_image);
  if (!ref) return null;
  const file = lookup<FileResource>(index, ref);
  if (!file) return null;
  const meta = ref.meta ?? {};
  return {
    url: new URL(file.attributes.uri.url, opts.cmsPublicUrl).toString(),
    alt: typeof meta.alt === 'string' ? meta.alt : '',
    width: Number(meta.width ?? 0),
    height: Number(meta.height ?? 0),
  };
}

function documentOf(node: KnowledgeNode, index: IncludedIndex): Document | null {
  const ref = one(node.relationships?.field_supporting_document);
  if (!ref) return null;
  const file = lookup<FileResource>(index, ref);
  // Not included means the caller may not see the file: do not advertise it.
  if (!file) return null;
  return {
    url: `/api/v1/files/${file.id}`,
    filename: file.attributes.filename,
    sizeBytes: Number(file.attributes.filesize),
  };
}

export function mapSummary(
  node: KnowledgeNode,
  index: IncludedIndex,
  opts: MapOptions,
): KnowledgeSummary {
  const a = node.attributes;
  return {
    id: node.id,
    title: a.title,
    summary: text(a.field_summary),
    category: categoryOf(node, index),
    contentOwner: a.field_content_owner ?? '',
    publishedAt: (a.field_published_date ?? '').slice(0, 10),
    updatedAt: new Date(a.changed).toISOString(),
    accessLevel: accessLevelOf(a.field_access_level),
    status: statusOf(node),
    featuredImage: imageOf(node, index, opts),
  };
}

export function mapDetail(
  node: KnowledgeNode,
  index: IncludedIndex,
  opts: MapOptions,
): KnowledgeDetail {
  const body = node.attributes.body;
  return {
    ...mapSummary(node, index, opts),
    // The stored source, through our own allowlist: Drupal's filter_html keeps the text of
    // a removed <script> in `processed`; the allowlist drops the element and its content.
    body: sanitizeBody(body?.value ?? body?.processed ?? '', opts.cmsPublicUrl),
    tags: many(node.relationships?.field_tags)
      .map((ref) => lookup<TermResource>(index, ref))
      .filter((t): t is TermResource => !!t)
      .map(mapTerm),
    supportingDocument: documentOf(node, index),
  };
}
