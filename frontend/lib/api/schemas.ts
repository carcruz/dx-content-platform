// Query validation for /api/v1, shared with pages (S09) so both read search params alike.
import { z } from 'zod';
import { ApiError, type ErrorDetail } from './errors';
import type { KnowledgeQuery } from './types';

export const SORTS = ['-publishedAt', 'publishedAt', 'title', '-title', '-updatedAt'] as const;
export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 50;

export const uuidSchema = z.uuid({ error: 'Must be a UUID' });

const int = (min: number, max?: number) => {
  let s = z.coerce.number({ error: 'Must be an integer' }).int('Must be an integer');
  s = s.min(min, `Must be at least ${min}`);
  if (max !== undefined) s = s.max(max, `Must be at most ${max}`);
  return s;
};

/** `GET /knowledge` query. Strict: unknown parameters are errors (AC-S07-05). */
export const knowledgeQuerySchema = z.strictObject(
  {
    q: z
      .string()
      .trim()
      .min(2, 'Must be at least 2 characters')
      .max(100, 'Must be at most 100 characters')
      .optional(),
    category: uuidSchema.optional(),
    tag: uuidSchema.optional(),
    accessLevel: z.enum(['public', 'restricted'], 'Must be public or restricted').optional(),
    status: z
      .enum(['published', 'draft', 'any'], 'Must be published, draft or any')
      .default('published'),
    sort: z.enum(SORTS, `Must be one of ${SORTS.join(', ')}`).default('-publishedAt'),
    page: int(1).default(1),
    pageSize: int(1, MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  },
  { error: 'Unknown parameter' },
);

export type ParsedKnowledgeQuery = z.output<typeof knowledgeQuerySchema>;

function detailsOf(error: z.ZodError): ErrorDetail[] {
  return error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => ({ field: key, message: 'Unknown parameter' }))
      : [{ field: issue.path.join('.') || 'query', message: issue.message }],
  );
}

/** Validates a query object (from a page or a handler). Throws 400 with per-field details. */
export function parseKnowledgeQuery(input: KnowledgeQuery | Record<string, unknown>) {
  const result = knowledgeQuerySchema.safeParse(input);
  if (!result.success) {
    throw new ApiError(400, 'bad_request', 'Invalid query parameters', detailsOf(result.error));
  }
  return result.data;
}

/**
 * URL search params -> plain object. A repeated parameter is a 400: the API takes one
 * value per parameter, and silently picking one would hide client bugs.
 */
export function searchParamsToObject(params: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  const repeated: ErrorDetail[] = [];
  for (const [key, value] of params) {
    if (key in out) repeated.push({ field: key, message: 'Must be given at most once' });
    out[key] = value;
  }
  if (repeated.length) throw new ApiError(400, 'bad_request', 'Invalid query parameters', repeated);
  return out;
}

/** Validates the `{id}` path segment. */
export function parseId(id: string): string {
  const result = uuidSchema.safeParse(id);
  if (!result.success) {
    throw new ApiError(400, 'bad_request', 'Invalid id', [
      { field: 'id', message: 'Must be a UUID' },
    ]);
  }
  return result.data;
}
