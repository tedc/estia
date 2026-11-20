/**
 * The security headers of every page of the webapp (SEC-13 of the security audit of 20/11),
 * set by `src/proxy.ts` with a fresh nonce per request: Next puts the nonce on its own scripts.
 *
 * - Scripts: only those with the nonce and what they load (`strict-dynamic`); `unsafe-eval` only
 *   in `next dev`, where React needs it.
 * - Styles: `unsafe-inline`, because the components use `style={…}` attributes, which a nonce
 *   cannot cover; a style cannot run code.
 * - The API is the only other origin the pages talk to (`connect-src`); forms post nowhere but
 *   here (`form-action 'self'`); nobody frames the register (`frame-ancestors 'none'`).
 */
export interface SecurityHeaderOptions {
  nonce: string;
  apiUrl: string;
  development: boolean;
  production: boolean;
  path: string;
}

/** Pages whose address carries a secret (a token, a confirmation code): no referrer at all. */
const SECRET_PAGES = [/^\/scegli-password(?:\/|$)/, /^\/scuole\/[^/]+\/mad\/conferma(?:\/|$)/];

export function contentSecurityPolicy(options: SecurityHeaderOptions): string {
  const api = originOf(options.apiUrl);
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${options.nonce}' 'strict-dynamic'${options.development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${api ? ` ${api}` : ''}${options.development ? ' ws: wss:' : ''}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function securityHeaders(options: SecurityHeaderOptions): [string, string][] {
  const headers: [string, string][] = [
    ['Content-Security-Policy', contentSecurityPolicy(options)],
    ['X-Frame-Options', 'DENY'],
    ['X-Content-Type-Options', 'nosniff'],
    [
      'Referrer-Policy',
      SECRET_PAGES.some((p) => p.test(options.path)) ? 'no-referrer' : 'same-origin',
    ],
    ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'],
    ['Cross-Origin-Opener-Policy', 'same-origin'],
  ];
  // HTTPS is the proxy's: the browser remembers it for two years (docs/deploy.md).
  if (options.production)
    headers.push(['Strict-Transport-Security', 'max-age=63072000; includeSubDomains']);
  return headers;
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}
