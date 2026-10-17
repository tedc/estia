import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Registro',
  description: 'Registro elettronico open source',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#1f4e79',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
