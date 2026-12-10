// Write validation for /api/v1 (S08), shared with the editor form (S10): the browser and
// the BFF run the same rules, and Drupal validates again on save. Client-safe: zod only.
import { z } from 'zod';

// No `new Function` code generation (D38): the pages' Content-Security-Policy has no
// 'unsafe-eval', and zod's probe for it would be reported as a violation in the browser.
z.config({ jitless: true });

const text = (missing: string, max: number) =>
  z.string({ error: missing }).trim().min(1, missing).max(max, `Must be at most ${max} characters`);

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

const featuredImageSchema = z.strictObject(
  {
    id: z.uuid({ error: 'Upload the image again' }),
    alt: text('Describe the image for people who cannot see it (alt text)', 255),
  },
  { error: 'Must be an object with id and alt' },
);

const fields = {
  title: text('Enter a title', 255),
  summary: text('Enter a summary', 1000),
  body: text('Enter the body text', 100_000),
  categoryId: z.uuid({ error: 'Choose a category' }),
  tagNames: z
    .array(text('Tags cannot be empty', 50), { error: 'Must be a list of tag names' })
    .max(10, 'Use at most 10 tags')
    .optional(),
  contentOwner: text('Enter the content owner', 255),
  publishedAt: z.iso.date({ error: 'Enter a date as YYYY-MM-DD' }),
  accessLevel: z.enum(['public', 'restricted'], { error: 'Choose an access level' }),
  status: z.enum(['draft', 'published'], { error: 'Choose a publication status' }),
  featuredImage: featuredImageSchema.nullable().optional(),
  supportingDocumentId: z.uuid({ error: 'Upload the document again' }).nullable().optional(),
};

/** `KnowledgeInput` (docs/openapi.yaml): body of `POST /api/v1/knowledge`. */
export const knowledgeInputSchema = z.strictObject(fields, { error: 'Unknown field' });
export type KnowledgeInput = z.output<typeof knowledgeInputSchema>;

/** `KnowledgePatch`: any subset of KnowledgeInput, at least one field. */
export const knowledgePatchSchema = z
  .strictObject(fields, { error: 'Unknown field' })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { error: 'Send at least one field' });
export type KnowledgePatch = z.output<typeof knowledgePatchSchema>;

/** Field names in the order the form shows them (error summary order). */
export const INPUT_FIELDS = [
  'title',
  'summary',
  'body',
  'categoryId',
  'tagNames',
  'contentOwner',
  'publishedAt',
  'accessLevel',
  'status',
  'featuredImage',
  'featuredImage.alt',
  'supportingDocumentId',
] as const;

/** "a, B ,b" -> ["a", "B"]: trimmed, empties dropped, duplicates removed case-insensitively. */
export function splitTags(value: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value.split(',')) {
    const name = raw.trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      out.push(name);
    }
  }
  return out;
}
