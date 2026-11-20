import { ConnectedPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';

// The return address of the register (CONNECTED_PATH): the school registers it exactly.
export const metadata: Metadata = { title: 'Collegamento al registro' };

export default function Connected() {
  return <ConnectedPage />;
}
