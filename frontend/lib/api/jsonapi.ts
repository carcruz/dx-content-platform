// The subset of the JSON:API document format (https://jsonapi.org/format/1.0/) that
// Drupal core returns and that the mappers read. Internal to lib/api: never exposed
// to /api/v1 consumers.

export interface ResourceIdentifier {
  type: string;
  id: string;
  meta?: Record<string, unknown>;
}

export interface Relationship {
  data: ResourceIdentifier | ResourceIdentifier[] | null;
}

export interface Resource<A = object> {
  type: string;
  id: string;
  attributes: A;
  relationships?: Record<string, Relationship>;
}

export interface Link {
  href: string;
}

export interface JsonApiDocument<D> {
  data: D;
  included?: Resource[];
  meta?: { count?: number | string } & Record<string, unknown>;
  links?: { self?: Link; next?: Link; prev?: Link };
}

export interface JsonApiErrorObject {
  status?: string;
  title?: string;
  detail?: string;
  meta?: Record<string, unknown>;
}

export interface JsonApiErrorDocument {
  errors: JsonApiErrorObject[];
}

/** Drupal formatted text (text_long, text_with_summary). */
export interface FormattedText {
  value: string | null;
  format?: string | null;
  processed?: string | null;
  summary?: string | null;
}

export interface KnowledgeNodeAttributes {
  title: string;
  status: boolean;
  changed: string;
  moderation_state?: string | null;
  body: FormattedText | null;
  field_summary: FormattedText | string | null;
  field_access_level: string;
  field_content_owner: string;
  field_published_date: string;
}

export interface FileAttributes {
  filename: string;
  uri: { value: string; url: string };
  filemime: string;
  filesize: number;
}

export interface TermAttributes {
  name: string;
}

export type KnowledgeNode = Resource<KnowledgeNodeAttributes>;
export type FileResource = Resource<FileAttributes>;
export type TermResource = Resource<TermAttributes>;
