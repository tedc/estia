import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (see docs/deploy.md).
  output: 'standalone',
  transpilePackages: ['@registro/contracts'],
};

export default nextConfig;
