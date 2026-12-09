import { api } from './http.js';

/**
 * Moves every published `[test]` item whose title contains `keyword` back to Draft, so
 * suites that run later (and reruns on the same stack) see only seeded content in the
 * anonymous listing (testing-strategy.md, "Tests that mutate data"). Editors keep them.
 */
export async function unpublishTestItems(keyword: string): Promise<number> {
  let count = 0;
  for (;;) {
    const res = await api<{ data: { id: string; title: string }[] }>(
      `/knowledge?q=${encodeURIComponent(keyword)}&pageSize=50`,
      { as: 'editor' },
    );
    if (res.status !== 200) throw new Error(`cleanup list failed with ${res.status}`);
    const items = res.body.data.filter((i) => i.title.startsWith('[test]'));
    if (items.length === 0) return count;
    for (const item of items) {
      const patch = await api(`/knowledge/${item.id}`, {
        as: 'editor',
        method: 'PATCH',
        body: { status: 'draft' },
      });
      if (patch.status !== 200) throw new Error(`cleanup of ${item.id} failed: ${patch.status}`);
      count++;
    }
  }
}
