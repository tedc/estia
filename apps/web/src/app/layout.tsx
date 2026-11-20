import type { Metadata, Viewport } from 'next';
import { Titillium_Web } from 'next/font/google';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/toast';
// The register's theme and frame, then the controls and blocks shared with the tools
// (packages/ui), then the screens: the order is the cascade.
import './globals.css';
import '@registro/ui/controls.css';
import '@registro/ui/blocks.css';
import './screens.css';

// Titillium Web, the typeface of the Italian public administration (Designers Italia, the
// Ministry's sites), served from our own build (next/font). Its figures are already tabular.
const sans = Titillium_Web({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Estia | Registro elettronico',
  description: 'Il registro elettronico open source. La scuola, insieme.',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#14161b' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Rendered at each request: the scripts carry the nonce of the request's CSP (src/proxy.ts).
  await connection();
  return (
    <html lang="it" className={sans.variable}>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
