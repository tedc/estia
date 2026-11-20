/**
 * The security headers of every answer of the API (SEC-13). The API answers JSON and files,
 * never pages to show: nothing may run, be framed or be guessed as another type. Swagger
 * (`/docs`) is a page, with its own scripts and styles from the API itself.
 * HSTS is asked of the reverse proxy, which holds TLS (docs/deploy.md).
 */
const COMMON: readonly [string, string][] = [
  ['x-content-type-options', 'nosniff'],
  ['x-frame-options', 'DENY'],
  ['referrer-policy', 'no-referrer'],
  ['cross-origin-opener-policy', 'same-origin'],
];

const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

// Swagger UI: its bundle and styles from /docs, an inline initializer, the spec from the API.
const DOCS_CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export function securityHeaders(url: string): [string, string][] {
  const docs = /^\/docs(?:[/?]|$)/.test(url);
  return [...COMMON, ['content-security-policy', docs ? DOCS_CSP : API_CSP]];
}
