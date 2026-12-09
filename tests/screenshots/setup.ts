import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { request } from '@playwright/test';
import { env } from '../support/env.js';

// Signs in once per role through the BFF and saves each session for the captures.

export const OUT_DIR = path.resolve(import.meta.dirname, '../../docs/screenshots');
const AUTH_DIR = path.resolve(import.meta.dirname, '../test-results/screenshots-auth');
export const authFile = (role: 'reader' | 'editor') => path.join(AUTH_DIR, `${role}.json`);

export default async function globalSetup() {
  mkdirSync(AUTH_DIR, { recursive: true });
  for (const role of ['reader', 'editor'] as const) {
    const ctx = await request.newContext({ baseURL: env.frontendUrl });
    const res = await ctx.post('/api/v1/auth/login', { data: env.credentials(role) });
    if (!res.ok()) throw new Error(`screenshots: signing in as ${role} gave ${res.status()}`);
    await ctx.storageState({ path: authFile(role) });
    await ctx.dispose();
  }
}
