import sanitizeHtml from 'sanitize-html';

// Server-side HTML sanitisation of rich text before it leaves /api/v1 (AC-S07-12).
// Drupal's basic_html format already filters on input; this allowlist is the second,
// independent layer, so a misconfigured text format in the CMS can never reach a page.

const ALLOWED_TAGS = [
  'p', 'br', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'b', 'i', 'u', 's', 'sub', 'sup',
  'blockquote', 'code', 'pre', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'a', 'img', 'figure',
  'figcaption', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'hr', 'cite',
  'abbr',
]; // prettier-ignore

/**
 * Returns `html` reduced to a safe allowlist: no scripts, event handlers, styles,
 * iframes or `javascript:` URLs. Root-relative image sources (Drupal inline images)
 * are made absolute against the CMS public URL so they load from any consumer.
 */
export function sanitizeBody(html: string, cmsPublicUrl: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'title', 'hreflang'],
      img: ['src', 'alt', 'width', 'height'],
      th: ['scope', 'colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
      abbr: ['title'],
      ol: ['start', 'type'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    transformTags: {
      img: (tagName, attribs) => ({
        tagName,
        attribs: attribs.src?.startsWith('/')
          ? { ...attribs, src: new URL(attribs.src, cmsPublicUrl).toString() }
          : attribs,
      }),
    },
  });
}
