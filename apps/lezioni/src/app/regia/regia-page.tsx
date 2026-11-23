'use client';

import { useSearchParams } from 'next/navigation';
import { Regia } from '../../components/regia';

/** `/regia/` (`?c=<canale>` to name the channel): the teacher's screen, with the projection it opens. */
export function RegiaPage() {
  const params = useSearchParams();
  const key = params.get('c');
  return <Regia channelKey={key && /^[A-Za-z0-9_-]{1,64}$/.test(key) ? key : null} />;
}
