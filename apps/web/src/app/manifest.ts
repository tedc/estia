import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Estia - Registro elettronico',
    short_name: 'Estia',
    description: 'Il registro elettronico open source. La scuola, insieme.',
    lang: 'it',
    // A stable identity and scope: on iPhone and iPad push arrives only to the app added to the
    // Home screen, and the service worker (`public/sw.js`) covers the whole site (NOT-3).
    id: '/',
    scope: '/',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#17324d',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
