import type { NextConfig } from 'next';

// A static site (`next build` writes `out/`), as apps/orario: no server, no database. Inside the
// register it will use the session (LEZ-7); NEXT_PUBLIC_BASE_PATH is the path it is published under.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  images: { unoptimized: true },
  transpilePackages: ['@registro/contracts', '@registro/lesson-deck', '@registro/ui'],
};

export default nextConfig;
