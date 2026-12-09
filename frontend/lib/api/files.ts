// Private supporting documents (D14): resolved and streamed through the BFF with the
// caller's credentials, so Drupal's file access (which follows node access) decides.
import { upstreamTimeoutMs } from './config';
import { drupalFetch, jsonApiGet } from './drupal';
import { ApiError, notFound, toApiError, UpstreamError } from './errors';
import type { FileResource } from './jsonapi';
import { parseId } from './schemas';
import type { Auth } from './types';

const PDF = 'application/pdf';

// File ids are only advertised to callers who can see the content, and file access
// denials carry no reason to tell restricted from draft. So: anonymous 403 -> 401
// (signing in may help, files matrix in S05), signed-in 403 -> 404.
const fileError = (err: unknown, auth: Auth): ApiError => {
  if (!(err instanceof UpstreamError)) return toApiError(err);
  if (err.status === 403) {
    return auth.kind === 'anonymous'
      ? new ApiError(401, 'authentication_required', 'Sign in to download this file.')
      : notFound('File not found');
  }
  if (err.status === 404) return notFound('File not found');
  return toApiError(err);
};

/** Streams the PDF with id `id`, or throws ApiError (401 anonymous on restricted, else 404). */
export async function streamFile(id: string, auth: Auth): Promise<Response> {
  const uuid = parseId(id);
  let file: FileResource;
  try {
    file = (await jsonApiGet<FileResource>(`/jsonapi/file/file/${uuid}`, auth)).data;
  } catch (err) {
    throw fileError(err, auth);
  }
  // Only supporting documents are served here: never a general proxy for CMS files.
  if (file.attributes.filemime !== PDF) throw notFound('File not found');

  // The timeout covers the headers only, so large files can stream for longer.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), upstreamTimeoutMs());
  let upstream: Response;
  try {
    upstream = await drupalFetch(file.attributes.uri.url, {
      auth,
      accept: PDF,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel();
    throw fileError(new UpstreamError(upstream.status, null), auth);
  }

  const filename = file.attributes.filename.replace(/["\\\r\n]/g, '_');
  const headers = new Headers({
    'Content-Type': PDF,
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  const length = upstream.headers.get('content-length');
  if (length) headers.set('Content-Length', length);
  return new Response(upstream.body, { status: 200, headers });
}
