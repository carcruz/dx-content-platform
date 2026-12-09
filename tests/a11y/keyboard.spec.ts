import { expect, test, type Page } from '@playwright/test';
import { PAGES } from './pages.js';
import { record, storageFor, type KeyboardResult } from './record.js';

// Accessibility suite, part 2 (D36): what axe cannot see. On the key pages, per role and
// width, with reduced motion requested:
// - the first Tab reaches "Skip to main content", and Enter moves focus to <main>;
// - tabbing through the whole page, every stop shows a visible focus indicator
//   (the pixels around the element change when it takes focus: WCAG 2.4.7);
// - focus never gets stuck on one element (no keyboard trap: WCAG 2.1.2);
// - nothing animates when the user asks for reduced motion (WCAG 2.3.3).

const MAX_STOPS = 150;
// A date input keeps focus while Tab moves through its day, month and year segments, so
// a trap is only reported after more repeats than any native control needs.
const TRAP_REPEATS = 6;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** Describes the focused element for the report, and tags it so it can be found again. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body || el === document.documentElement) return null;
    el.dataset.a11yStop ??= String(document.querySelectorAll('[data-a11y-stop]').length);
    const name = (el.getAttribute('aria-label') || el.textContent?.trim() || el.id || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 40);
    return { key: el.dataset.a11yStop, label: `${el.tagName.toLowerCase()} "${name}"` };
  });

/** True when the area around the focused element looks different with and without focus. */
async function focusIsVisible(page: Page, key: string): Promise<boolean> {
  const box = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  if (box.width === 0 && box.height === 0) return false;
  const vp = page.viewportSize()!;
  const pad = 8;
  const x = Math.max(0, box.x - pad);
  const y = Math.max(0, box.y - pad);
  const clip = {
    x,
    y,
    width: Math.max(1, Math.min(vp.width, box.x + box.width + pad) - x),
    height: Math.max(1, Math.min(vp.height, box.y + box.height + pad) - y),
  };
  const shot = () => page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
  const withFocus = await shot();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  const without = await shot();
  // Focus it again: after keyboard use, programmatic focus keeps :focus-visible, and the
  // next Tab continues from here.
  await page.evaluate((k) => {
    (document.querySelector(`[data-a11y-stop="${k}"]`) as HTMLElement | null)?.focus();
  }, key);
  return !withFocus.equals(without);
}

for (const role of ['anonymous', 'reader', 'editor'] as const) {
  test.describe(`keyboard as ${role}`, () => {
    test.use({ storageState: storageFor(role) });

    for (const c of PAGES.filter((p) => p.role === role && p.keyboard)) {
      test(c.name, async ({ page }, info) => {
        const result: KeyboardResult = {
          tabStops: 0,
          unfocusable: [],
          trapped: null,
          skipLink: false,
          animations: [],
        };
        try {
          await page.goto(c.path);
          await c.prepare?.(page);

          result.animations = await page.evaluate(() =>
            document
              .getAnimations()
              .filter((a) => {
                const d = a.effect?.getComputedTiming().duration;
                return a.playState === 'running' && typeof d === 'number' && d > 10;
              })
              .map((a) => {
                const t = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null;
                return `${t?.tagName.toLowerCase() ?? '?'}.${t?.className ?? ''}`;
              }),
          );

          await page.keyboard.press('Tab');
          const first = await focused(page);
          if (first && /skip to main content/i.test(first.label)) {
            await page.keyboard.press('Enter');
            result.skipLink = await page.evaluate(
              () => document.activeElement?.id === 'main-content',
            );
          }

          // Start again from the top and walk every tab stop.
          await page.reload();
          let previous: string | null = null;
          let repeats = 0;
          const seen = new Set<string>();
          for (let i = 0; i < MAX_STOPS; i++) {
            await page.keyboard.press('Tab');
            const now = await focused(page);
            if (!now || (seen.has(now.key) && now.key !== previous)) break; // left the page or wrapped
            if (now.key === previous) {
              if (++repeats >= TRAP_REPEATS) {
                result.trapped = now.label;
                break;
              }
              continue;
            }
            repeats = 0;
            previous = now.key;
            seen.add(now.key);
            result.tabStops++;
            if (!(await focusIsVisible(page, now.key))) result.unfocusable.push(now.label);
          }
        } finally {
          record(info, c, { kind: 'keyboard', keyboard: result });
        }

        expect(result.skipLink, 'first Tab reaches the skip link and it moves focus to main').toBe(
          true,
        );
        expect(result.tabStops, 'the page has tab stops').toBeGreaterThan(0);
        expect(result.trapped, 'keyboard trap').toBeNull();
        expect(result.unfocusable, 'tab stops without a visible focus indicator').toEqual([]);
        expect(result.animations, 'animations running with reduced motion').toEqual([]);
      });
    }
  });
}
