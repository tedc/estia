'use client';

import type { ReactNode } from 'react';
import { PaletteProvider } from '@/components/palette';
import { SessionProvider } from '@/components/session';
import { Shell } from '@/components/shell';

/** Every signed-in page: session, ⌘K and the sidebar shaped by the role. */
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <PaletteProvider>
      <SessionProvider>{(session) => <Shell session={session}>{children}</Shell>}</SessionProvider>
    </PaletteProvider>
  );
}
