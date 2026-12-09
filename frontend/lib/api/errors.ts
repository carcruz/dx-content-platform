// The single API error shape (AGENTS.md "API errors", docs/openapi.yaml Error).

export type ErrorCode =
  | 'bad_request'
  | 'authentication_required'
  | 'invalid_credentials'
  | 'forbidden'
  | 'admin_use_cms'
  | 'not_found'
  | 'method_not_allowed'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'validation_failed'
  | 'upstream_unavailable'
  | 'internal_error';

export interface ErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  toBody() {
    return {
      error: {
        status: this.status,
        code: this.code,
        message: this.message,
        ...(this.details ? { details: this.details } : {}),
      },
    };
  }
}

/** A non-2xx answer from Drupal, kept raw until it is mapped to an ApiError. */
export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`CMS responded with ${status}`);
    this.name = 'UpstreamError';
  }

  /** Concatenated JSON:API error details and reasons, for the 401-vs-404 decision. */
  get reasons(): string {
    const errors = (this.body as { errors?: unknown } | null)?.errors;
    if (!Array.isArray(errors)) return '';
    return errors
      .map((e: { detail?: unknown; meta?: { reason?: unknown } }) =>
        [e?.detail, e?.meta?.reason].filter((s) => typeof s === 'string').join(' '),
      )
      .join(' ');
  }
}

export const notFound = (message = 'Content not found') => new ApiError(404, 'not_found', message);

export const upstreamUnavailable = () =>
  new ApiError(503, 'upstream_unavailable', 'The content service is unavailable. Try again later.');

/**
 * Generic Drupal -> API mapping. Callers with more context (the detail endpoint, the
 * file proxy) handle 403 themselves first; see `forbiddenOnItem`.
 */
export function fromUpstream(err: UpstreamError): ApiError {
  if (err.status === 401) {
    return new ApiError(401, 'authentication_required', 'Your session is invalid or has expired.');
  }
  if (err.status === 403) return new ApiError(403, 'forbidden', 'You are not allowed to do this.');
  if (err.status === 404) return notFound();
  if (err.status >= 500) return upstreamUnavailable();
  // Any other 4xx means we built a request Drupal rejected: our bug, not the caller's.
  return new ApiError(500, 'internal_error', 'Unexpected error.');
}

/**
 * Drupal answers 403 for every item the caller may not see. The S05 matrix (D15) wants:
 * 401 when an anonymous caller asks for a published restricted item (signing in helps),
 * and 404 otherwise (drafts stay hidden). `knowledge_access` marks the restricted case
 * in the access reason; anything unmarked fails closed to 404.
 */
export function forbiddenOnItem(
  err: UpstreamError,
  anonymous: boolean,
  what = 'Content',
): ApiError {
  if (anonymous && /restricted/i.test(err.reasons)) {
    return new ApiError(
      401,
      'authentication_required',
      `Sign in to view this ${what.toLowerCase()}.`,
    );
  }
  return notFound(`${what} not found`);
}

/** Anything thrown inside a handler -> the one error shape. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof UpstreamError) return fromUpstream(err);
  return new ApiError(500, 'internal_error', 'Unexpected error.');
}
