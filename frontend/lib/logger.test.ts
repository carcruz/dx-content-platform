// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formatLine } from './logger';
import { runWithRequestId } from './request-id';

describe('logger (S11)', () => {
  it('formats one JSON line with ts, level, service and msg', () => {
    const line = JSON.parse(formatLine('info', 'hello', { route: '/x' }));
    expect(line).toMatchObject({ level: 'info', service: 'frontend', msg: 'hello', route: '/x' });
    expect(Date.parse(line.ts)).not.toBeNaN();
    expect(line.requestId).toBeUndefined();
  });

  it('includes the current request ID', () => {
    const line = runWithRequestId('req-42', () => JSON.parse(formatLine('warn', 'x')));
    expect(line.requestId).toBe('req-42');
  });

  it('serialises errors instead of dropping them', () => {
    const line = JSON.parse(formatLine('error', 'x', { error: new Error('boom') }));
    expect(line.error).toMatchObject({ name: 'Error', message: 'boom' });
  });
});
