import { describe, expect, it } from 'vitest';
import { openapi, operations, responseValidator } from '../support/contract.js';

// The contract itself must be usable before any endpoint is tested against it.
describe('docs/openapi.yaml', () => {
  it('is OpenAPI 3.1 with unique operation ids', () => {
    expect((openapi as unknown as { openapi: string }).openapi).toBe('3.1.0');
    const ids = [...operations.keys()];
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('compiles a validator for every documented JSON response', () => {
    for (const [id, op] of operations) {
      for (const status of Object.keys(op.responses)) {
        const res = op.responses[status];
        const isJson = !!res?.$ref || Object.keys(res?.content ?? {}).includes('application/json');
        if (isJson)
          expect(() => responseValidator(id, Number(status)), `${id} ${status}`).not.toThrow();
      }
    }
  });

  it('accepts a valid error body and rejects an off-contract one', () => {
    const validate = responseValidator('getKnowledge', 404);
    expect(
      validate({ error: { status: 404, code: 'not_found', message: 'Content not found' } }),
    ).toBe(true);
    expect(validate({ message: 'Not found' })).toBe(false);
    expect(validate({ error: { status: 404, code: 'nope', message: 'x' } })).toBe(false);
  });
});
