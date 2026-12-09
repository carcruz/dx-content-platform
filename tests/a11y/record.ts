import { writeFileSync } from 'node:fs';
import path from 'node:path';
import type { TestInfo } from '@playwright/test';
import type { Audit } from '../support/a11y.js';
import { authFile, RAW_DIR } from './setup.js';
import { slug, type A11yRole, type PageCase } from './pages.js';

export interface KeyboardResult {
  tabStops: number;
  unfocusable: string[];
  trapped: string | null;
  skipLink: boolean;
  animations: string[];
}

export type Result = { kind: 'axe'; audit: Audit } | { kind: 'keyboard'; keyboard: KeyboardResult };

export type RawEntry = {
  project: string;
  role: A11yRole;
  page: string;
  path: string;
} & Result;

/** Saves one result for the report (a11y/report.ts), whatever the test's outcome. */
export function record(info: TestInfo, c: PageCase, entry: Result) {
  const full: RawEntry = {
    project: info.project.name,
    role: c.role,
    page: c.name,
    path: c.path,
    ...entry,
  };
  const file = `${full.kind}-${info.project.name}-${c.role}-${slug(c.name)}.json`;
  writeFileSync(path.join(RAW_DIR, file), JSON.stringify(full, null, 2));
}

export const storageFor = (role: A11yRole) =>
  role === 'anonymous' ? { cookies: [], origins: [] } : authFile(role);
