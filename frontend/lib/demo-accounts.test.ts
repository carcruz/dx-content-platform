import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPublicDemo, parseDemoAccounts } from './demo-accounts';

describe('parseDemoAccounts', () => {
  it('shows nothing when unset or empty (every local stack)', () => {
    expect(parseDemoAccounts(undefined)).toEqual([]);
    expect(parseDemoAccounts('')).toEqual([]);
  });

  it('parses the demo pairs in order, with what each role can do', () => {
    expect(parseDemoAccounts('reader:reader-demo, editor:editor-demo')).toEqual([
      { username: 'reader', password: 'reader-demo', canDo: expect.stringContaining('Reads') },
      { username: 'editor', password: 'editor-demo', canDo: expect.stringContaining('publishes') },
    ]);
  });

  it('ignores unknown accounts and malformed pairs', () => {
    expect(parseDemoAccounts('admin:x,editor,reader:,<b>:y,reader:ok')).toEqual([
      { username: 'reader', password: 'ok', canDo: expect.any(String) },
    ]);
  });
});

describe('isPublicDemo', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is false on a local stack, where DEMO_ACCOUNTS is empty', () => {
    vi.stubEnv('DEMO_ACCOUNTS', '');
    expect(isPublicDemo()).toBe(false);
  });

  it('is true when the demo sets its logins', () => {
    vi.stubEnv('DEMO_ACCOUNTS', 'reader:reader-demo,editor:editor-demo');
    expect(isPublicDemo()).toBe(true);
  });
});
