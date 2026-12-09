import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BLOCKING, type Finding } from '../support/a11y.js';
import { PAGES } from './pages.js';
import type { RawEntry } from './record.js';
import { RAW_DIR, REPORT_DIR } from './setup.js';

// Global teardown for the accessibility suite (D36): turns the raw results into
// a11y-report/report.md (GitHub run summary, docs snapshot) and report.json.

type AxeEntry = Extract<RawEntry, { kind: 'axe' }>;
type KeyEntry = Extract<RawEntry, { kind: 'keyboard' }>;

const PROJECTS = ['desktop', 'phone'] as const;
const ROLE_LABEL = { anonymous: 'Visitor', reader: 'Reader', editor: 'Editor' } as const;

const count = (findings: Finding[], impacts: (i: string) => boolean) =>
  findings.filter((f) => impacts(f.impact)).reduce((n, f) => n + f.nodes, 0);

function cell(entry: AxeEntry | undefined): string {
  if (!entry) return 'not run';
  const { findings } = entry.audit;
  const fails = count(findings, (i) => BLOCKING.has(i));
  const warns = count(findings, (i) => !BLOCKING.has(i));
  if (fails) return `**fail** (${fails})`;
  if (warns) return `pass, ${warns} warning${warns === 1 ? '' : 's'}`;
  return 'pass';
}

export function buildReport(entries: RawEntry[], meta: { commit: string; date: string }) {
  const axe = entries.filter((e): e is AxeEntry => e.kind === 'axe');
  const keys = entries.filter((e): e is KeyEntry => e.kind === 'keyboard');
  const find = (project: string, role: string, page: string) =>
    axe.find((e) => e.project === project && e.role === role && e.page === page);
  const engine = axe[0]?.audit.engine ?? 'axe-core';

  const all = axe.flatMap((e) => e.audit.findings.map((f) => ({ ...f, entry: e })));
  const failures = all.filter((f) => BLOCKING.has(f.impact));
  const warnings = all.filter((f) => !BLOCKING.has(f.impact));
  const keyProblems = keys.filter(
    (k) =>
      !k.keyboard.skipLink ||
      k.keyboard.trapped ||
      k.keyboard.unfocusable.length ||
      k.keyboard.animations.length,
  );

  const lines: string[] = [];
  lines.push(
    `Generated on ${meta.date} from commit \`${meta.commit}\` with ${engine} ` +
      '(WCAG 2.0, 2.1 and 2.2, levels A and AA) and Playwright keyboard checks.',
    '',
    `- **${axe.length}** page audits (${PAGES.length} pages and states, at desktop and phone width)`,
    `- **${failures.length}** failing rule${failures.length === 1 ? '' : 's'} (serious or critical), **${warnings.length}** warning${warnings.length === 1 ? '' : 's'} (moderate or minor)`,
    `- **${keys.length}** keyboard runs, **${keyProblems.length}** with problems`,
    '',
    '### Pages',
    '',
    '| Page or state | Signed in as | Desktop | Phone |',
    '|---|---|---|---|',
  );
  for (const p of PAGES) {
    const cells = PROJECTS.map((pr) => cell(find(pr, p.role, p.name)));
    lines.push(`| ${p.name} | ${ROLE_LABEL[p.role]} | ${cells.join(' | ')} |`);
  }

  lines.push('', '### Keyboard', '');
  lines.push(
    '| Page | Signed in as | Width | Tab stops | Skip link | Focus always visible | No trap | Reduced motion |',
    '|---|---|---|---|---|---|---|---|',
  );
  const yes = (ok: boolean) => (ok ? 'yes' : '**no**');
  for (const k of [...keys].sort(
    (a, b) => a.page.localeCompare(b.page) || a.project.localeCompare(b.project),
  )) {
    const kb = k.keyboard;
    lines.push(
      `| ${k.page} | ${ROLE_LABEL[k.role]} | ${k.project} | ${kb.tabStops} | ${yes(kb.skipLink)} | ` +
        `${kb.unfocusable.length ? `**no**: ${kb.unfocusable.join(', ')}` : 'yes'} | ` +
        `${kb.trapped ? `**trapped** on ${kb.trapped}` : 'yes'} | ${yes(!kb.animations.length)} |`,
    );
  }

  const byRule = (list: typeof all) => {
    const rules = new Map<string, typeof all>();
    for (const f of list) rules.set(f.id, [...(rules.get(f.id) ?? []), f]);
    return [...rules.entries()];
  };
  for (const [title, list] of [
    ['Failures', failures],
    ['Warnings', warnings],
  ] as const) {
    if (!list.length) continue;
    lines.push('', `### ${title}`, '');
    for (const [id, items] of byRule(list)) {
      const f = items[0]!;
      lines.push(`- [\`${id}\`](${f.helpUrl}) (${f.impact}): ${f.help}. Seen on:`);
      for (const i of items) {
        lines.push(
          `  - ${i.entry.page} (${ROLE_LABEL[i.entry.role]}, ${i.entry.project}): \`${i.targets.join('`, `')}\``,
        );
      }
    }
  }
  return lines.join('\n') + '\n';
}

export default async function globalTeardown() {
  if (!existsSync(RAW_DIR)) return;
  const entries = readdirSync(RAW_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(path.join(RAW_DIR, f), 'utf8')) as RawEntry);
  const meta = {
    commit: (process.env.A11Y_COMMIT || process.env.GITHUB_SHA || 'unknown').slice(0, 7),
    date: new Date().toISOString().slice(0, 10),
  };
  writeFileSync(path.join(REPORT_DIR, 'report.md'), buildReport(entries, meta));
  writeFileSync(
    path.join(REPORT_DIR, 'report.json'),
    JSON.stringify({ ...meta, entries }, null, 2),
  );
  console.log(`Accessibility report: ${path.relative(process.cwd(), REPORT_DIR)}/report.md`);
}
