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
