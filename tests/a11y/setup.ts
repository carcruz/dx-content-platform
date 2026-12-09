import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { request } from '@playwright/test';
import { env } from '../support/env.js';

// Global setup for the accessibility suite (D36): clears the last report and signs in
// once per role through the BFF, saving each session for the tests to reuse.

export const REPORT_DIR = path.resolve(import.meta.dirname, '../a11y-report');
export const RAW_DIR = path.join(REPORT_DIR, 'raw');
export const authFile = (role: 'reader' | 'editor') =>
  path.join(REPORT_DIR, '.auth', `${role}.json`);

export default async function globalSetup() {
  rmSync(REPORT_DIR, { recursive: true, force: true });
  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(path.join(REPORT_DIR, '.auth'), { recursive: true });
  for (const role of ['reader', 'editor'] as const) {
    const ctx = await request.newContext({ baseURL: env.frontendUrl });
    const res = await ctx.post('/api/v1/auth/login', { data: env.credentials(role) });
    if (!res.ok()) throw new Error(`a11y setup: signing in as ${role} gave ${res.status()}`);
    await ctx.storageState({ path: authFile(role) });
    await ctx.dispose();
  }
}
