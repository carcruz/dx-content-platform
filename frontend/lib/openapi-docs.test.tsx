import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ApiDocsPage from '@/app/api-docs/page';
import { ApiText } from '@/components/ApiText';
import openapi from '@/lib/api/openapi.json';
import { describeSchema, operationsByTag, schemas } from './openapi-docs';

const doc = openapi as unknown as Record<string, unknown>;
const paths = doc.paths as Record<string, Record<string, { operationId?: string }>>;
const allOperationIds = Object.values(paths).flatMap((item) =>
  ['get', 'post', 'put', 'patch', 'delete']
    .map((m) => item[m]?.operationId)
    .filter((id): id is string => Boolean(id)),
);

describe('openapi-docs', () => {
  it('describes refs, arrays, unions, formats and enums', () => {
    expect(describeSchema({ $ref: '#/components/schemas/Term' })).toEqual({
      type: 'Term',
      refs: ['Term'],
    });
    expect(
      describeSchema({ type: 'array', items: { $ref: '#/components/schemas/Term' } }).type,
    ).toBe('array of Term');
    expect(
      describeSchema({ oneOf: [{ $ref: '#/components/schemas/Image' }, { type: 'null' }] }).type,
    ).toBe('Image or null');
    expect(describeSchema({ type: 'string', format: 'uuid' }).type).toBe('string (uuid)');
    expect(describeSchema({ type: 'integer', minimum: 1, maximum: 50 }).constraints).toBe(
      'min 1, max 50',
    );
    expect(describeSchema({ type: 'string', enum: ['a', 'b'] }).enumValues).toEqual(['a', 'b']);
  });

  it('lists every operation exactly once, with resolved parameters and responses', () => {
    const ops = operationsByTag(doc).flatMap((t) => t.operations);
    expect(ops.map((o) => o.id).sort()).toEqual([...allOperationIds].sort());
    const list = ops.find((o) => o.id === 'listKnowledge')!;
    expect(list.auth).toBe('optional');
    expect(list.parameters.find((p) => p.name === 'pageSize')?.schema.constraints).toBe(
      'min 1, max 50',
    );
    expect(list.parameters.find((p) => p.name === 'accessLevel')?.schema.enumValues).toEqual([
      'public',
      'restricted',
    ]);
    const create = ops.find((o) => o.id === 'createKnowledge')!;
    expect(create.auth).toBe('required');
    expect(create.requestBody?.schema.type).toBe('KnowledgeInput');
    expect(create.responses.find((r) => r.status === '422')?.body?.type).toBe('Error');
  });

  it('lists every component schema', () => {
    const names = Object.keys(
      ((doc.components as Record<string, unknown>).schemas ?? {}) as Record<string, unknown>,
    );
    expect(schemas(doc).map((s) => s.name)).toEqual(names);
  });
});

describe('ApiText', () => {
  it('renders code, bold and lists as elements, never as HTML', () => {
    const { container } = render(
      <ApiText text={'Intro with `code` and **bold**.\n\n- one\n- two <script>x</script>'} />,
    );
    expect(container.querySelector('code')?.textContent).toBe('code');
    expect(container.querySelector('strong')?.textContent).toBe('bold');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('script')).toBeNull();
  });
});

describe('/api-docs page', () => {
  it('[AC-S13-04] renders every operation and schema from the bundled contract, offline', () => {
    render(<ApiDocsPage />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      (doc.info as { title: string }).title,
    );
    const ops = operationsByTag(doc).flatMap((t) => t.operations);
    for (const op of ops) {
      const heading = document.getElementById(
        `op-${op.id.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}`,
      );
      expect(heading, op.id).not.toBeNull();
      expect(within(heading!).getByText(op.path)).toBeTruthy();
    }
    for (const s of schemas(doc)) {
      expect(document.getElementById(`schema-${s.name.toLowerCase()}`), s.name).not.toBeNull();
    }
    // Every in-page link points at an element that exists.
    for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
      expect(
        document.getElementById(link.getAttribute('href')!.slice(1)),
        link.href,
      ).not.toBeNull();
    }
  });
});
