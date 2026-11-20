import type { NextConfig } from 'next';

// A static site (`next build` writes `out/`): no server, no database, publishable as it is on
// GitHub Pages or any web space. NEXT_PUBLIC_BASE_PATH is the path it is published under
// (`/estia-verifica` for the Pages of a project); the other settings are in src/tool.ts.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  images: { unoptimized: true },
  transpilePackages: [
    '@registro/contracts',
    '@registro/test-paper',
    '@registro/tool-kit',
    '@registro/ui',
  ],
};

export default nextConfig;
