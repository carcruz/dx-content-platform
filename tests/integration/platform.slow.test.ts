import { execFileSync } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { unpublishTestItems } from '../support/cleanup.js';
import { repoRoot } from '../support/env.js';
import { fileForm, pdf, png } from '../support/files.js';
import { api } from '../support/http.js';
import { categoryId } from '../support/seed.js';

// Spec S01, slow live check (@slow): it takes the whole stack down and up again.
// Opt-in locally with `SLOW=1 npm --prefix tests run test:integration -- platform.slow`;
// CI runs it in the stack job.

const compose = (...args: string[]) =>
  execFileSync('docker', ['compose', ...args], { cwd: repoRoot, encoding: 'utf8', stdio: 'pipe' });

interface Detail {
  data: {
    id: string;
    title: string;
    featuredImage: { url: string } | null;
    supportingDocument: { url: string } | null;
  };
}

describe.skipIf(!process.env.SLOW)('@slow S01 platform, live', () => {
  afterAll(() => unpublishTestItems('persistence'));

  it(
    '[AC-S01-08] content, images and documents survive docker compose down && up',
    { timeout: 10 * 60_000 },
    async () => {
      const image = await api<{ id: string }>('/uploads/images', {
        as: 'editor',
        method: 'POST',
        body: fileForm(png(6, 4), 'persist.png', 'image/png'),
      });
      expect(image.status).toBe(201);
      const doc = await api<{ id: string }>('/uploads/documents', {
        as: 'editor',
        method: 'POST',
        body: fileForm(pdf(), 'persist.pdf', 'application/pdf'),
      });
      expect(doc.status).toBe(201);

      const title = `[test] persistence ${Date.now()}`;
      const created = await api<Detail>('/knowledge', {
        as: 'editor',
        method: 'POST',
        body: {
          title,
          summary: 'Checks that data survives a restart.',
          body: '<p>Persistence check.</p>',
          categoryId: categoryId('Research'),
          contentOwner: 'QA Team',
          publishedAt: '2026-12-09',
          accessLevel: 'public',
          status: 'published',
          featuredImage: { id: image.body.id, alt: 'A grey rectangle' },
          supportingDocumentId: doc.body.id,
        },
      });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      const { id, featuredImage, supportingDocument } = created.body.data;

      // No -v: named volumes (database, public and private files, OAuth keys) must survive.
      compose('down');
      compose('up', '-d', '--wait');

      // Anonymous checks from here on. The first requests may reuse keep-alive sockets the
      // old containers closed, so retry.
      const fetchAfter = async () => {
        try {
          const res = await api<Detail>(`/knowledge/${id}`);
          return res.status === 200 ? res.body.data.title : `status ${res.status}`;
        } catch (error) {
          return String(error);
        }
      };
      await expect.poll(fetchAfter, { timeout: 60_000, interval: 2_000 }).toBe(title);
      expect((await fetch(featuredImage!.url)).status).toBe(200);
      const fileUrl = supportingDocument!.url.replace(/^\/api\/v1/, '');
      expect((await api(fileUrl)).status).toBe(200);

      // The editor's session from before the restart still works: restarting the CMS must
      // not revoke OAuth tokens (it did when init re-saved the OAuth consumers every start).
      const signedIn = await api<{ meta: { total: number } }>('/knowledge?status=any&pageSize=1', {
        as: 'editor',
      });
      expect(signedIn.status, JSON.stringify(signedIn.body)).toBe(200);
    },
  );
});
