// API v1 types. Mirrors docs/openapi.yaml (components.schemas); keep in step with it.

export type AccessLevel = 'public' | 'restricted';
export type Status = 'published' | 'draft';

export interface Term {
  id: string;
  name: string;
}

export interface Image {
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface Document {
  url: string;
  filename: string;
  sizeBytes: number;
}

export interface KnowledgeSummary {
  id: string;
  title: string;
  summary: string;
  category: Term;
  contentOwner: string;
  publishedAt: string;
  updatedAt: string;
  accessLevel: AccessLevel;
  status: Status;
  featuredImage: Image | null;
}

export interface KnowledgeDetail extends KnowledgeSummary {
  body: string;
  tags: Term[];
  supportingDocument: Document | null;
}

export interface KnowledgeList {
  data: KnowledgeSummary[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
  links: { self: string; next: string | null; prev: string | null };
}

export type KnowledgeSort = '-publishedAt' | 'publishedAt' | 'title' | '-title' | '-updatedAt';

export interface KnowledgeQuery {
  q?: string;
  category?: string;
  tag?: string;
  accessLevel?: AccessLevel;
  status?: 'published' | 'draft' | 'any';
  sort?: KnowledgeSort;
  page?: number;
  pageSize?: number;
}

/**
 * Who is calling. Pages and route handlers resolve this from the session or bearer token
 * (lib/api/auth.ts). `roles` is optional: the session (S06) knows them already; for a raw
 * bearer token they are looked up from the CMS only when a check needs them.
 */
export type Auth =
  | { kind: 'anonymous' }
  | {
      kind: 'bearer';
      token: string;
      roles?: string[];
      /** Set when the token came from the `kh_session` cookie (S06), not a header. */
      session?: { sid: string; name: string };
    };
