import { join } from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (docker/web/Dockerfile, docs/deploy.md).
  output: 'standalone',
  // Trace from the monorepo root, so the bundle keeps the workspace packages it imports and lands
  // at `.next/standalone/apps/web/server.js` on every machine.
  outputFileTracingRoot: join(__dirname, '../..'),
  transpilePackages: ['@registro/contracts', '@registro/ui'],
};

export default nextConfig;
