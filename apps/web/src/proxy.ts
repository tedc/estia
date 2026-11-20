import { type NextRequest, NextResponse } from 'next/server';
import { securityHeaders } from '@/lib/security-headers';

/**
 * Every page gets a fresh nonce and the security headers (SEC-13): Next reads the nonce from the
 * request's Content-Security-Policy and puts it on its own scripts, so the pages are rendered at
 * each request (the root layout waits for it).
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const headers = securityHeaders({
    nonce,
    apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001',
    development: process.env.NODE_ENV === 'development',
    production: process.env.NODE_ENV === 'production',
    path: request.nextUrl.pathname,
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  for (const [name, value] of headers)
    if (name === 'Content-Security-Policy') requestHeaders.set(name, value);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  for (const [name, value] of headers) response.headers.set(name, value);
  return response;
}

export const config = {
  matcher: [
    {
      // Not the files of the build, the images and the service worker: they run no page.
      source: '/((?!_next/static|_next/image|icon|spid.svg|cie.svg|sw.js|manifest.webmanifest).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
