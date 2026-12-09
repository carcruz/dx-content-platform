// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { sanitizeBody } from './sanitize';

const cms = 'http://localhost:8080';

describe('sanitizeBody', () => {
  it('[AC-S07-12] removes <script> elements and their content', () => {
    const out = sanitizeBody('<p>ok</p><script>alert(1)</script><SCRIPT src="x.js"></SCRIPT>', cms);
    expect(out).toBe('<p>ok</p>');
  });

  it('[AC-S07-12] removes event handlers, styles, iframes and javascript: URLs', () => {
    const out = sanitizeBody(
      '<p onclick="x()" style="color:red">a</p><iframe src="https://e.x"></iframe>' +
        '<a href="javascript:alert(1)">b</a><img src="x" onerror="x()"><svg onload="x()"></svg>',
      cms,
    );
    expect(out).not.toMatch(/onclick|style=|iframe|javascript:|onerror|svg|onload/i);
    expect(out).toContain('<p>a</p>');
  });

  it('keeps the editorial markup of basic_html', () => {
    const html =
      '<h2>Title</h2><p><strong>b</strong> <em>i</em> <a href="https://www.ebi.ac.uk/">l</a></p>' +
      '<ul><li>one</li></ul><blockquote>q</blockquote>';
    expect(sanitizeBody(html, cms)).toBe(html);
  });

  it('makes root-relative inline image sources absolute against the CMS', () => {
    expect(sanitizeBody('<img src="/sites/default/files/a.png" alt="A">', cms)).toBe(
      '<img src="http://localhost:8080/sites/default/files/a.png" alt="A" />',
    );
  });
});
