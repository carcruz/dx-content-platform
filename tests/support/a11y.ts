import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** WCAG 2.0, 2.1 and 2.2, levels A and AA: the target in AGENTS.md. */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Impacts that fail a test. `moderate` and `minor` are reported as warnings (D36). */
export const BLOCKING = new Set(['serious', 'critical']);

export interface Finding {
  id: string;
  impact: string;
  help: string;
  helpUrl: string;
  nodes: number;
  targets: string[];
}

export interface Audit {
  engine: string;
  findings: Finding[];
  passes: number;
  incomplete: number;
}

/** Runs axe on the page as it is now and returns every violation, blocking or not. */
export async function audit(page: Page): Promise<Audit> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return {
    engine: `${results.testEngine.name} ${results.testEngine.version}`,
    findings: results.violations.map((v) => ({
      id: v.id,
      impact: v.impact ?? 'unknown',
      help: v.help,
      helpUrl: v.helpUrl,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
    })),
    passes: results.passes.length,
    incomplete: results.incomplete.length,
  };
}

export const blocking = (findings: Finding[]) => findings.filter((f) => BLOCKING.has(f.impact));

/** Fails on any `serious` or `critical` axe violation (WCAG 2.2 AA rules). */
export async function expectNoA11yViolations(page: Page): Promise<void> {
  const { findings } = await audit(page);
  expect(
    blocking(findings).map((v) => `${v.id}: ${v.help} (${v.nodes} nodes)`),
    'accessibility violations',
  ).toEqual([]);
}
