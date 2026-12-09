// Write side of /api/v1 (spec S08). Every Drupal call carries the caller's own token, so
// Drupal's entity, field and moderation access decide; the BFF never writes with elevated
// credentials. The role check here only fails fast with a clear error.
import type { z } from 'zod';
import { recordContentWrite, type WriteOperation } from '@/lib/metrics';
import { isEditor, rolesFor } from './auth';
import { cmsPublicUrl } from './config';
import { drupalFetch, jsonApiGet, jsonApiRequest } from './drupal';
import { ApiError, notFound, toApiError, UpstreamError, type ErrorDetail } from './errors';
import { isPdf, sniffImage } from './file-types';
import type { FileResource, KnowledgeNode, TermResource } from './jsonapi';
import { getKnowledge } from './knowledge';
import { zodDetails } from './request';
import { sanitizeBody } from './sanitize';
import { parseId } from './schemas';
import type { Auth, KnowledgeDetail } from './types';
import {
  DOCUMENT_MAX_BYTES,
  IMAGE_MAX_BYTES,
  knowledgeInputSchema,
  knowledgePatchSchema,
  type KnowledgePatch,
} from './write-schemas';

const NODES = '/jsonapi/node/knowledge_content';
const JSONAPI = 'application/vnd.api+json';

/** 401 for anonymous callers, 403 for signed-in callers without the editor role. */
export async function requireEditor(auth: Auth): Promise<void> {
  if (auth.kind === 'anonymous') {
    throw new ApiError(401, 'authentication_required', 'Sign in to change content.');
  }
  if (!isEditor(await rolesFor(auth))) {
    throw new ApiError(403, 'forbidden', 'Only editors can change content.');
  }
}

// Drupal field -> API input field, for mapping Drupal's 422 violations onto the form.
const FIELD_OF: Record<string, string> = {
  title: 'title',
  field_summary: 'summary',
  body: 'body',
  field_category: 'categoryId',
  field_tags: 'tagNames',
  field_content_owner: 'contentOwner',
  field_published_date: 'publishedAt',
  field_access_level: 'accessLevel',
  moderation_state: 'status',
  field_featured_image: 'featuredImage',
  field_supporting_document: 'supportingDocumentId',
};

/** Drupal's JSON:API 422 (constraint violations) -> `details: [{field, message}]`. */
export function violationDetails(body: unknown): ErrorDetail[] {
  const errors = (body as { errors?: unknown } | null)?.errors;
  if (!Array.isArray(errors)) return [];
  return errors.map((e: { detail?: unknown; source?: { pointer?: unknown } }) => {
    const pointer = typeof e?.source?.pointer === 'string' ? e.source.pointer : '';
    const drupalField = pointer.match(/^\/data\/(?:attributes|relationships)\/([^/]+)/)?.[1];
    const field = (drupalField && FIELD_OF[drupalField]) ?? 'body';
    const detail = typeof e?.detail === 'string' ? e.detail : 'Invalid value';
    // Drupal prefixes the detail with its own field name ("title: This value ...").
    return { field, message: detail.replace(/^[\w.]+:\s*/, '') };
  });
}

const invalid = (details: ErrorDetail[]) =>
  new ApiError(422, 'validation_failed', 'Some fields are invalid', details);

/** Checks that referenced entities exist; collects every problem into one 422. */
async function checkReferences(input: KnowledgePatch, auth: Auth): Promise<void> {
  const exists = async (path: string, ok: (r: unknown) => boolean): Promise<boolean> => {
    try {
      return ok((await jsonApiGet(path, auth)).data);
    } catch (err) {
      if (err instanceof UpstreamError && [403, 404, 400].includes(err.status)) return false;
      throw err;
    }
  };
  const fileWithMime = (prefix: string) => (d: unknown) =>
    (d as FileResource).attributes.filemime.startsWith(prefix);
  const checks: Promise<ErrorDetail | null>[] = [];
  if (input.categoryId) {
    const id = input.categoryId;
    checks.push(
      exists(`/jsonapi/taxonomy_term/category/${id}`, () => true).then((ok) =>
        ok ? null : { field: 'categoryId', message: 'No category with this id' },
      ),
    );
  }
  if (input.featuredImage) {
    const id = input.featuredImage.id;
    checks.push(
      exists(`/jsonapi/file/file/${id}`, fileWithMime('image/')).then((ok) =>
        ok ? null : { field: 'featuredImage.id', message: 'No uploaded image with this id' },
      ),
    );
  }
  if (input.supportingDocumentId) {
    const id = input.supportingDocumentId;
    checks.push(
      exists(`/jsonapi/file/file/${id}`, fileWithMime('application/pdf')).then((ok) =>
        ok ? null : { field: 'supportingDocumentId', message: 'No uploaded PDF with this id' },
      ),
    );
  }
  const problems = (await Promise.all(checks)).filter((d): d is ErrorDetail => d !== null);
  if (problems.length) throw invalid(problems);
}

/**
 * Tag names -> term ids. Existing tags are reused, matched case-insensitively (the
 * database collation, double-checked here); unknown ones are created with the caller's
 * token ("create terms in tags", editor role).
 */
async function resolveTags(names: string[], auth: Auth): Promise<string[]> {
  const unique = [...new Map(names.map((n) => [n.trim().toLowerCase(), n.trim()])).values()];
  const ids: string[] = [];
  for (const name of unique) {
    const p = new URLSearchParams({
      'filter[name]': name,
      'fields[taxonomy_term--tags]': 'name',
    });
    const found = await jsonApiGet<TermResource[]>(`/jsonapi/taxonomy_term/tags?${p}`, auth);
    const match = found.data.find((t) => t.attributes.name.toLowerCase() === name.toLowerCase());
    if (match) {
      ids.push(match.id);
      continue;
    }
    const created = await jsonApiRequest<TermResource>('/jsonapi/taxonomy_term/tags', {
      auth,
      method: 'POST',
      headers: { 'Content-Type': JSONAPI },
      body: JSON.stringify({ data: { type: 'taxonomy_term--tags', attributes: { name } } }),
    });
    ids.push(created.data.id);
  }
  return ids;
}

/** API input -> JSON:API attributes and relationships (only the fields present). */
async function toJsonApi(input: KnowledgePatch, auth: Auth) {
  const attributes: Record<string, unknown> = {};
  const relationships: Record<string, unknown> = {};
  if (input.title !== undefined) attributes.title = input.title;
  if (input.summary !== undefined) {
    attributes.field_summary = { value: input.summary, format: 'plain_text' };
  }
  if (input.body !== undefined) {
    // AC-S08-10: sanitised before it is stored (and again on every read).
    const body = sanitizeBody(input.body, cmsPublicUrl()).trim();
    if (!body) throw invalid([{ field: 'body', message: 'Enter the body text' }]);
    attributes.body = { value: body, format: 'basic_html' };
  }
  if (input.contentOwner !== undefined) attributes.field_content_owner = input.contentOwner;
  if (input.publishedAt !== undefined) attributes.field_published_date = input.publishedAt;
  if (input.accessLevel !== undefined) attributes.field_access_level = input.accessLevel;
  if (input.status !== undefined) attributes.moderation_state = input.status;
  if (input.categoryId !== undefined) {
    relationships.field_category = {
      data: { type: 'taxonomy_term--category', id: input.categoryId },
    };
  }
  if (input.tagNames !== undefined) {
    const ids = await resolveTags(input.tagNames, auth);
    relationships.field_tags = { data: ids.map((id) => ({ type: 'taxonomy_term--tags', id })) };
  }
  if (input.featuredImage !== undefined) {
    relationships.field_featured_image = {
      data: input.featuredImage
        ? { type: 'file--file', id: input.featuredImage.id, meta: { alt: input.featuredImage.alt } }
        : null,
    };
  }
  if (input.supportingDocumentId !== undefined) {
    relationships.field_supporting_document = {
      data: input.supportingDocumentId
        ? { type: 'file--file', id: input.supportingDocumentId, meta: { display: true } }
        : null,
    };
  }
  return { attributes, relationships };
}

/** Drupal write errors -> API errors (422 details, 403, 404, 503). */
function writeError(err: unknown): ApiError {
  if (err instanceof UpstreamError && err.status === 422) {
    const details = violationDetails(err.body);
    return invalid(details.length ? details : [{ field: 'body', message: 'Invalid value' }]);
  }
  return toApiError(err);
}

async function tracked<T>(operation: WriteOperation, work: () => Promise<T>): Promise<T> {
  try {
    const result = await work();
    recordContentWrite(operation, 'ok');
    return result;
  } catch (err) {
    const e = toApiError(err);
    recordContentWrite(
      operation,
      e.status === 422 || e.status === 400
        ? 'validation'
        : e.status === 401 || e.status === 403
          ? 'forbidden'
          : 'error',
    );
    throw e;
  }
}

function parseInput<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body);
  if (!result.success) throw invalid(zodDetails(result.error));
  return result.data;
}

/** POST /api/v1/knowledge. Returns the stored item as the API shows it. */
export function createKnowledge(
  body: () => Promise<unknown>,
  auth: Auth,
): Promise<KnowledgeDetail> {
  return tracked('create', async () => {
    await requireEditor(auth);
    const input = parseInput(knowledgeInputSchema, await body());
    await checkReferences(input, auth);
    const { attributes, relationships } = await toJsonApi(input, auth);
    let created: KnowledgeNode;
    try {
      created = (
        await jsonApiRequest<KnowledgeNode>(NODES, {
          auth,
          method: 'POST',
          headers: { 'Content-Type': JSONAPI },
          body: JSON.stringify({
            data: { type: 'node--knowledge_content', attributes, relationships },
          }),
        })
      ).data;
    } catch (err) {
      throw writeError(err);
    }
    return getKnowledge(created.id, auth);
  });
}

/** PATCH /api/v1/knowledge/{id}: only the fields sent change. */
export function updateKnowledge(
  id: string,
  body: () => Promise<unknown>,
  auth: Auth,
): Promise<KnowledgeDetail> {
  return tracked('update', async () => {
    await requireEditor(auth);
    const uuid = parseId(id);
    const input = parseInput(knowledgePatchSchema, await body());
    await checkReferences(input, auth);
    const { attributes, relationships } = await toJsonApi(input, auth);
    try {
      await jsonApiRequest<KnowledgeNode>(`${NODES}/${uuid}`, {
        auth,
        method: 'PATCH',
        headers: { 'Content-Type': JSONAPI },
        body: JSON.stringify({
          data: { type: 'node--knowledge_content', id: uuid, attributes, relationships },
        }),
      });
    } catch (err) {
      if (err instanceof UpstreamError && err.status === 404) throw notFound();
      throw writeError(err);
    }
    return getKnowledge(uuid, auth);
  });
}

// ---- Uploads -------------------------------------------------------------------------

/** The `file` part of a multipart body, with size checks before and after reading. */
async function readUpload(
  request: Request,
  maxBytes: number,
): Promise<{ bytes: Uint8Array; name: string }> {
  const type = request.headers.get('content-type') ?? '';
  if (!/^multipart\/form-data/i.test(type)) {
    throw new ApiError(415, 'unsupported_media_type', 'Send the file as multipart/form-data.');
  }
  const tooLarge = () =>
    new ApiError(413, 'payload_too_large', `The file is larger than ${maxBytes / 1024 / 1024} MB.`);
  // Refuse early when the declared size is clearly over (multipart overhead allowed).
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > maxBytes + 64 * 1024) throw tooLarge();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, 'bad_request', 'The multipart body could not be read.');
  }
  const file = form.get('file');
  if (!(file instanceof Blob)) {
    throw new ApiError(422, 'validation_failed', 'No file was sent', [
      { field: 'file', message: 'Choose a file' },
    ]);
  }
  if (file.size > maxBytes) throw tooLarge();
  if (file.size === 0) {
    throw new ApiError(422, 'validation_failed', 'The file is empty', [
      { field: 'file', message: 'The file is empty' },
    ]);
  }
  const name = file instanceof File ? file.name : '';
  return { bytes: new Uint8Array(await file.arrayBuffer()), name };
}

/** A safe file name with the extension that matches the detected type. */
export function safeFilename(name: string, ext: string, fallback: string): string {
  const base = name
    .replace(/\.[^.]*$/, '')
    .replace(/[^\w-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  return `${base || fallback}.${ext}`;
}

/** Sends bytes to a JSON:API file field upload endpoint with the caller's token. */
async function uploadToField(
  field: 'field_featured_image' | 'field_supporting_document',
  bytes: Uint8Array,
  filename: string,
  auth: Auth,
): Promise<FileResource> {
  const res = await drupalFetch(`${NODES}/${field}`, {
    auth,
    method: 'POST',
    body: Buffer.from(bytes),
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `file; filename="${filename}"`,
    },
  });
  const body = (await res.json().catch(() => null)) as { data?: FileResource } | null;
  if (!res.ok || !body?.data) {
    const err = new UpstreamError(res.status, body);
    if (res.status === 422) throw writeError(err);
    throw toApiError(err);
  }
  return body.data;
}

const unsupported = (what: string) =>
  new ApiError(415, 'unsupported_media_type', `The file is not ${what}.`);

/** POST /api/v1/uploads/images: PNG, JPEG or WebP by content, at most 5 MB. */
export async function uploadImage(request: Request, auth: Auth) {
  await requireEditor(auth);
  const { bytes, name } = await readUpload(request, IMAGE_MAX_BYTES);
  const info = sniffImage(bytes);
  if (!info) throw unsupported('a PNG, JPEG or WebP image');
  const filename = safeFilename(name, info.ext, 'image');
  const file = await uploadToField('field_featured_image', bytes, filename, auth);
  return {
    id: file.id,
    url: new URL(file.attributes.uri.url, cmsPublicUrl()).toString(),
    width: info.width,
    height: info.height,
  };
}

/** POST /api/v1/uploads/documents: PDF by content, at most 10 MB. */
export async function uploadDocument(request: Request, auth: Auth) {
  await requireEditor(auth);
  const { bytes, name } = await readUpload(request, DOCUMENT_MAX_BYTES);
  if (!isPdf(bytes)) throw unsupported('a PDF');
  const filename = safeFilename(name, 'pdf', 'document');
  const file = await uploadToField('field_supporting_document', bytes, filename, auth);
  return { id: file.id, filename: file.attributes.filename, sizeBytes: file.attributes.filesize };
}
