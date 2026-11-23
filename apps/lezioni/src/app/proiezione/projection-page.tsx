'use client';

import { useSearchParams } from 'next/navigation';
import { Projector } from '../../components/projector';

/** `/proiezione/?c=<canale>`: the window the Regia opens on the board, on the channel it names. */
export function ProjectionPage() {
  const params = useSearchParams();
  return <Projector channelKey={params.get('c')} />;
}
