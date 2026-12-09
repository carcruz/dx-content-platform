# Accessibility

Knowledge Hub targets **WCAG 2.2 level AA**. This page explains how that is checked, shows
the latest results, and lists what automated tools cannot check. The design choices behind
it (landmarks, forms, announcements) are in
[Design and user experience](./design-ux.md#accessibility-wcag-22-aa).

## How it is checked

Accessibility has its own test suite, separate from the end-to-end journeys
([D36](../decisions.md#d36--a-dedicated-accessibility-suite-with-its-own-ci-step-and-a-published-report-accepted)).

| Check | What it proves | Where |
|---|---|---|
| **axe on every page and state** | No WCAG 2.0, 2.1 or 2.2 (A and AA) rule that a machine can test is broken: contrast, names, labels, landmarks, heading order, ARIA, target size | 23 pages and states, as visitor, reader and editor, at desktop (1280 px) and phone (390 px) width |
| **Skip link** | The first Tab reaches *Skip to main content*, and Enter moves focus to `<main>` (2.4.1) | Key pages, both widths |
| **Focus always visible** | Tabbing through the whole page, every stop changes how it looks when it takes focus (2.4.7) | Key pages, both widths |
| **No keyboard trap** | Tab always moves on; focus never gets stuck (2.1.2) | Key pages, both widths |
| **Reduced motion** | With *reduce motion* switched on, nothing animates (2.3.3) | Key pages, both widths |
| **Journeys** | The E2E journeys run axe on every page they visit, and one journey signs in and creates content with the keyboard only | `make test-e2e` |
| **Components** | Error summary focus, `aria-invalid`, live regions and labels render correctly | Vitest, `npm test` in `frontend/` |

**What fails the build:** any serious or critical axe violation, or any keyboard check.
Moderate and minor axe findings are reported as warnings.

The page catalogue is `tests/a11y/pages.ts`. A new page or state needs a row there,
otherwise it is not audited.

### Run it

```bash
make test-a11y     # the suite; report in tests/a11y-report/report.md
make a11y-report   # the suite, then copy the report into this page
```

In CI it is its own step, **Accessibility**, in the `stack` job. It runs even when the E2E
step failed. The report appears in the run summary and is kept as the
`accessibility-report` artifact for 30 days, with the Playwright HTML report.

## Latest results

<!--@include: ./accessibility-results.md-->

## What automated checks cannot tell

Tools find a large share of issues, not all of them. These need a person:

- **Screen readers.** Not yet done: a walkthrough of the main journeys with VoiceOver
  (macOS, iOS) and NVDA (Windows): search, open an item, sign in, create and publish.
- **Meaning.** Whether alt text describes the image, link text makes sense out of context,
  and error messages say how to fix the problem.
- **Zoom and reflow.** Content at 200% and 400% zoom, and with larger text spacing (1.4.4,
  1.4.10, 1.4.12). The phone-width run covers part of reflow.
- **Focus not hidden.** No focused element is covered by something else, such as a sticky
  header (2.4.11).
- **Speech and switch control.** Visible labels match accessible names, so *click Sign in*
  works (2.5.3).

The other known gaps are listed under
[Known gaps](./design-ux.md#known-gaps).
