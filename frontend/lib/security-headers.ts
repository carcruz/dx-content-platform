// Security headers for every page (decision D38).
//
// The Content-Security-Policy carries a fresh nonce per request: Next.js reads it from the
// request's CSP header and adds it to its own scripts, so only scripts this server rendered
// can run. Injected markup that slips past the body sanitiser still cannot run script,
// load a plugin, change the base URL, post a form elsewhere or be framed.
//
// Styles allow 'unsafe-inline': the overview positions its bands with inline custom
// properties (style="--top: …"), which a nonce cannot cover. Style injection is a far
// smaller risk than script injection, and the body sanitiser drops style attributes.

export interface CspOptions {
  nonce: string;
  /** Origin of the CMS's public files (featured and inline images). */
  cmsPublicUrl: string;
  /** Development mode: React needs 'unsafe-eval' for its debugging stack traces. */
  dev?: boolean;
  /** The site is served over HTTPS: ask browsers to upgrade any http:// subresource. */
  https?: boolean;
}

const originOf = (url: string): string | null => {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

/** The Content-Security-Policy header value for one page response. */
export function contentSecurityPolicy({ nonce, cmsPublicUrl, dev, https }: CspOptions): string {
  const cms = originOf(cmsPublicUrl);
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${cms ? ` ${cms}` : ''}`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ];
  return directives.join('; ');
}

/** A random, single-use nonce (128 bits, base64). */
export function newNonce(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64');
}

/**
 * Headers for every response, pages and API alike (set in next.config.ts). HSTS is left
 * to the HTTPS edge (Caddy on the demo): it means nothing over plain HTTP.
 */
export const STATIC_SECURITY_HEADERS: ReadonlyArray<{ key: string; value: string }> = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];
