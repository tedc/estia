import type { Metadata, Viewport } from 'next';
import { Titillium_Web } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

// Titillium Web: the typeface of the Italian public administration design system (Designers Italia).
const body = Titillium_Web({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Registro',
  description: 'Registro elettronico open source',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = { themeColor: '#0066cc' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it" className={body.variable}>
      <body>{children}</body>
    </html>
  );
}
