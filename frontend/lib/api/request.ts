// Request body helpers for /api/v1 write routes: one behaviour for every endpoint.
import type { z } from 'zod';
import { ApiError, type ErrorDetail } from './errors';

/** Hard cap for JSON bodies; content bodies are small (the body field is HTML text). */
const MAX_JSON_BYTES = 1024 * 1024;

/** The parsed JSON body. 415 for another content type, 413 if too large, 400 if malformed. */
export async function readJson(request: Request): Promise<unknown> {
  const type = request.headers.get('content-type') ?? '';
  if (!/^application\/json\s*(;|$)/i.test(type)) {
    throw new ApiError(415, 'unsupported_media_type', 'Send the body as application/json.');
  }
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_JSON_BYTES) {
    throw new ApiError(413, 'payload_too_large', 'The request body is too large.');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, 'bad_request', 'The request body is not valid JSON.');
  }
}

/** Zod issues -> API `details`, one entry per field (dotted path). */
export function zodDetails(error: z.ZodError): ErrorDetail[] {
  return error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => ({ field: key, message: 'Unknown field' }))
      : [{ field: issue.path.join('.') || 'input', message: issue.message }],
  );
}
