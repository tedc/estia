'use client';

import type { LessonDeck } from '@registro/lesson-deck';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Regia } from '../../components/regia';
import { editorDeck } from '../../editor/browser-deck';

/**
 * `/regia/` (`?c=<canale>` to name the channel): the teacher's screen, with the projection it opens.
 * `?d=scrivi` opens the lesson of the editor as it is in this browser («Prova in Regia»).
 */
export function RegiaPage() {
  const params = useSearchParams();
  const key = params.get('c');
  const fromEditor = params.get('d') === 'scrivi';
  const [deck, setDeck] = useState<LessonDeck | null | undefined>(fromEditor ? undefined : null);
  useEffect(() => {
    if (fromEditor) setDeck(editorDeck());
  }, [fromEditor]);
  if (deck === undefined) return null;
  return (
    <Regia
      channelKey={key && /^[A-Za-z0-9_-]{1,64}$/.test(key) ? key : null}
      initialDeck={deck ?? undefined}
    />
  );
}
