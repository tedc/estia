import { join } from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (docker/web/Dockerfile, docs/deploy.md).
  output: 'standalone',
  // Trace from the monorepo root, so the bundle keeps the workspace packages it imports and lands
  // at `.next/standalone/apps/web/server.js` on every machine.
  outputFileTracingRoot: join(__dirname, '../..'),
  transpilePackages: ['@registro/contracts', '@registro/ui'],
  // No «X-Powered-By: Next.js» (SEC-13).
  poweredByHeader: false,
  // The files the proxy does not see (build, images, service worker) get the plain defences;
  // the pages get these and the CSP with its nonce from src/proxy.ts.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
