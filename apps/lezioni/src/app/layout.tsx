import { ToolProvider } from '@registro/tool-kit/react';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { tool } from '../tool';
// The neutral theme and base of packages/ui, the shared controls and blocks, the frame of the
// tools, then the tool's own look and the wall: the order is the cascade.
import '@registro/ui/tokens.css';
import '@registro/ui/base.css';
import '@registro/ui/controls.css';
import '@registro/ui/blocks.css';
import '@registro/tool-kit/frame.css';
import './theme.css';
import './wall.css';
import './regia.css';
import './scrivi.css';
import './print.css';

export const metadata: Metadata = {
  title: { default: `${tool.name} | Estia`, template: `%s | ${tool.name}` },
  description: tool.tagline,
  icons: { icon: `${tool.config.basePath}/icon.svg` },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#161616' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <body>
        <ToolProvider tool={tool}>{children}</ToolProvider>
      </body>
    </html>
  );
}
