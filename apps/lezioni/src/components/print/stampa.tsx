'use client';

import {
  answerSheet,
  handout,
  handoutQuery,
  type LessonDeck,
  outline,
  presetRules,
  shownSlides,
} from '@registro/lesson-deck';
import { ToolFrame, toolHref, useTool } from '@registro/tool-kit/react';
import { useMemo } from 'react';
import { AnswerSheet, HandoutSheet, OutlineSheet } from './sheets';

export const PRINT_VIEWS = ['dispensa', 'scaletta', 'foglio'] as const;
export type PrintView = (typeof PRINT_VIEWS)[number];

const VIEW_LABELS: Record<PrintView, string> = {
  dispensa: 'Dispensa',
  scaletta: 'Scaletta',
  foglio: 'Foglio delle risposte',
};

/** The view of the address (`?v=`): the handout when it says nothing or something unknown. */
/** Where the lesson comes from: the editor's copy, the invented one, or none in the editor. */
export type LessonOrigin = 'editor' | 'demo' | 'missing';

const ORIGIN_TEXT: Record<LessonOrigin, string> = {
  editor: 'la lezione di Scrivi in questo browser.',
  demo: 'una lezione inventata.',
  missing: 'una lezione inventata: in questo browser Scrivi non ha ancora una lezione.',
};

export function readView(value: string | null): PrintView {
  return (PRINT_VIEWS as readonly string[]).includes(value ?? '')
    ? (value as PrintView)
    : 'dispensa';
}

/**
 * The address of a view, keeping where the lesson comes from (`d=scrivi`) and the slides of the handout
 * (the outline and the sheet ignore them, so the choice survives a look at them).
 */
export function printQuery(view: PrintView, fromEditor: boolean, picks: number[] | null): string {
  const parts = [`v=${view}`];
  if (fromEditor) parts.push('d=scrivi');
  const slides = handoutQuery(picks);
  if (slides) parts.push(slides);
  return `?${parts.join('&')}`;
}

/**
 * «Stampa» (LEZ-13; plan docs/plans/2026-11-21-lezioni.md §7): the handout, the outline and the answer
 * sheet of a lesson, printed by the browser («Salva come PDF» makes the PDF). Everything lives in the
 * address, as in arthistory: `?v=` the sheet, `?s=0&s=3` the slides of the handout, `?d=scrivi` the
 * lesson of the editor in this browser; so a handout is a link and comes out the same every time. The
 * choices disappear in print (`no-print`).
 */
export function Stampa({
  deck,
  origin,
  view,
  picks,
  fromEditor,
}: {
  deck: LessonDeck;
  origin: LessonOrigin;
  view: PrintView;
  picks: number[] | null;
  fromEditor: boolean;
}) {
  const tool = useTool();
  const rules = useMemo(() => presetRules(deck.preset), [deck.preset]);
  const shown = useMemo(() => shownSlides(deck), [deck]);
  const chosen = (i: number) => picks === null || picks.includes(i);
  return (
    <ToolFrame current="tool">
      <div className="print-controls no-print">
        <h1 className="tool-title">Stampa: {VIEW_LABELS[view]}</h1>
        <p className="muted">
          «{deck.title || 'Lezione senza titolo'}», {ORIGIN_TEXT[origin]} Il PDF lo fa il browser:
          «Stampa», poi «Salva come PDF».
        </p>
        <nav aria-label="Che cosa stampare" className="print-views">
          {PRINT_VIEWS.map((v) => (
            <a
              key={v}
              className="btn line"
              href={toolHref(tool, `/stampa/${printQuery(v, fromEditor, picks)}`)}
              aria-current={v === view ? 'page' : undefined}
            >
              {VIEW_LABELS[v]}
            </a>
          ))}
        </nav>
        {view === 'dispensa' ? (
          <form method="get" action={toolHref(tool, '/stampa/')} className="print-picks">
            <input type="hidden" name="v" value="dispensa" />
            {fromEditor ? <input type="hidden" name="d" value="scrivi" /> : null}
            <fieldset>
              <legend>Le slide della dispensa (senza sceglierne nessuna escono tutte)</legend>
              <ul>
                {shown.map((slide, i) => (
                  <li key={slide.id}>
                    <label>
                      <input type="checkbox" name="s" value={i} defaultChecked={chosen(i)} />{' '}
                      {i + 1}. {slide.title || 'Slide senza titolo'}
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <button type="submit" className="btn line">
              Aggiorna la dispensa
            </button>
          </form>
        ) : null}
        <p>
          <button type="button" className="btn accent" onClick={() => window.print()}>
            Stampa
          </button>
        </p>
      </div>
      {view === 'dispensa' ? <HandoutSheet handout={handout(deck, picks, rules)} /> : null}
      {view === 'scaletta' ? (
        <OutlineSheet title={deck.title} outline={outline(deck, rules)} />
      ) : null}
      {view === 'foglio' ? <AnswerSheet title={deck.title} rows={answerSheet(deck)} /> : null}
    </ToolFrame>
  );
}
