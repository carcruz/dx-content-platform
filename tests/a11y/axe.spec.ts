import { expect, test } from '@playwright/test';
import { audit, blocking } from '../support/a11y.js';
import { PAGES } from './pages.js';
import { record, storageFor } from './record.js';

// Accessibility suite, part 1 (D36): axe with the WCAG 2.2 AA rules on every page and
// state in pages.ts, per role, at desktop and phone width. Serious and critical
// violations fail the test; moderate and minor ones go to the report as warnings.

for (const role of ['anonymous', 'reader', 'editor'] as const) {
  test.describe(`axe as ${role}`, () => {
    test.use({ storageState: storageFor(role) });

    for (const c of PAGES.filter((p) => p.role === role)) {
      test(c.name, async ({ page }, info) => {
        await page.goto(c.path);
        await c.prepare?.(page);
        const result = await audit(page);
        record(info, c, { kind: 'axe', audit: result });
        expect(
          blocking(result.findings).map(
            (f) => `${f.id} (${f.impact}): ${f.help} at ${f.targets.join(', ')}`,
          ),
          'serious or critical accessibility violations',
        ).toEqual([]);
      });
    }
  });
}
