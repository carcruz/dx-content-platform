import { execFileSync } from 'node:child_process';
import { composePs } from '../support/docker.js';
import { repoRoot, env } from '../support/env.js';
import { drupalToken, jsonapi } from '../support/http.js';
import { categoryId } from '../support/seed.js';

// Helpers for the CMS lane suites (S02–S05). Kept next to the suites that use them.

export const compose = (...args: string[]): string =>
  execFileSync('docker', ['compose', ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

/** Runs a command in the running cms container (as its default user, www-data). */
export const cmsExec = (...cmd: string[]): string => compose('exec', '-T', 'cms', ...cmd);

/** Runs a drush command inside the cms container. */
export const drush = (...args: string[]): string => cmsExec('drush', ...args);

/** Waits until the cms container reports healthy again. */
export async function waitForCmsHealthy(timeoutMs = 180_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const cms = composePs().find((s) => s.Service === 'cms');
    if (cms?.State === 'running' && cms.Health === 'healthy') return;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('cms did not become healthy in time');
}

/** GET on the CMS (not JSON:API), optionally with a bearer token. */
export async function cmsGet(
  path: string,
  token?: string,
): Promise<{ status: number; text: string; headers: Headers }> {
  const doFetch = () =>
    fetch(`${env.cmsUrl}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      redirect: 'manual',
    });
  // A pooled keep-alive socket may have been closed by Apache while a test
  // stopped or restarted a container: retry once on a fresh connection.
  const res = await doFetch().catch(() => doFetch());
  return { status: res.status, text: await res.text(), headers: res.headers };
}

export interface JsonApiNode {
  id: string;
  attributes: Record<string, unknown> & {
    title: string;
    moderation_state?: string;
    status: boolean;
    changed: string;
  };
  relationships: Record<string, { data: unknown }>;
}

/** Creates a knowledge_content node through JSON:API as the editor. Title starts with [test]. */
export async function createTestItem(
  overrides: Record<string, unknown> = {},
): Promise<JsonApiNode> {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const res = await jsonapi<{ data: JsonApiNode }>('/node/knowledge_content', {
    as: 'editor',
    method: 'POST',
    body: {
      data: {
        type: 'node--knowledge_content',
        attributes: {
          title: `[test] cms lane ${suffix}`,
          field_summary: {
            value: 'Created by the CMS lane integration tests.',
            format: 'plain_text',
          },
          body: { value: '<p>Test body.</p>', format: 'basic_html' },
          field_content_owner: 'Test Team',
          field_published_date: '2026-12-01',
          ...overrides,
        },
        relationships: {
          field_category: {
            data: { type: 'taxonomy_term--category', id: categoryId('Research') },
          },
        },
      },
    },
  });
  if (res.status !== 201) {
    throw new Error(`createTestItem failed with ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return res.body.data;
}

/** PATCHes attributes of a knowledge_content node as the editor. */
export async function patchItem(
  id: string,
  attributes: Record<string, unknown>,
): Promise<JsonApiNode> {
  const res = await jsonapi<{ data: JsonApiNode }>(`/node/knowledge_content/${id}`, {
    as: 'editor',
    method: 'PATCH',
    body: { data: { type: 'node--knowledge_content', id, attributes } },
  });
  if (res.status !== 200) {
    throw new Error(`patchItem failed with ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return res.body.data;
}

export { drupalToken };
