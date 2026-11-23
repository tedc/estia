'use client';

import { handoutPicks, type LessonDeck, shownSlides } from '@registro/lesson-deck';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { type LessonOrigin, readView, Stampa } from '../../components/print/stampa';
import { demoDeck } from '../../demo';
import { editorDeck } from '../../editor/browser-deck';

/**
 * `/stampa/?v=dispensa|scaletta|foglio&s=0&s=3`: the lesson of the editor with `d=scrivi` (this
 * browser's copy, as «Prova in Regia»), otherwise the invented lesson until the drawer (LEZ-7).
 */
export function StampaPage() {
  const params = useSearchParams();
  const fromEditor = params.get('d') === 'scrivi';
  const view = readView(params.get('v'));
  // One string, so the choice is read again only when the address changes.
  const chosen = params.getAll('s').join('\u0000');
  const [loaded, setLoaded] = useState<{ deck: LessonDeck; origin: LessonOrigin } | undefined>(
    fromEditor ? undefined : { deck: demoDeck(), origin: 'demo' },
  );
  useEffect(() => {
    if (!fromEditor) return;
    const deck = editorDeck();
    setLoaded(deck ? { deck, origin: 'editor' } : { deck: demoDeck(), origin: 'missing' });
  }, [fromEditor]);
  const picks = useMemo(
    () =>
      loaded
        ? handoutPicks(chosen ? chosen.split('\u0000') : [], shownSlides(loaded.deck).length)
        : null,
    [loaded, chosen],
  );
  if (!loaded) return null;
  return (
    <Stampa
      deck={loaded.deck}
      origin={loaded.origin}
      view={view}
      picks={picks}
      fromEditor={fromEditor}
    />
  );
}
