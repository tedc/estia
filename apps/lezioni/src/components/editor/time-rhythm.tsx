'use client';

import type { LessonDeck, LessonRules } from '@registro/lesson-deck';
import { Meter } from '@registro/ui/blocks';
import { rhythmStrip, timeBar } from '../../editor/rhythm';

/**
 * The time bar and the rhythm strip (LEZ-11): the minutes against the measure of the kind, in words, and
 * one cell for each slide shown, as wide as its minutes, with its move. Active moves carry ▴ and «la
 * classe lavora» in the name, a run of passive moves too long carries «!» and a sentence: never only a
 * colour. A cell selects its slide.
 */
export function TimeAndRhythm({
  deck,
  rules,
  selectedId,
  onSelect,
}: {
  deck: LessonDeck;
  rules: LessonRules;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const time = timeBar(deck, rules);
  const rhythm = rhythmStrip(deck, rules);
  return (
    <div className="scrivi-stack">
      <p className="scrivi-time" data-state={time.state}>
        <strong>Durata:</strong> {time.words}
      </p>
      <Meter
        ratio={time.ratio}
        tone={time.state === 'long' ? 'red' : time.state === 'short' ? 'amber' : undefined}
      />
      {rhythm.cells.length ? (
        <ol className="scrivi-rhythm" aria-label="Il ritmo, slide per slide">
          {rhythm.cells.map((cell) => {
            const active = cell.register === 'active';
            const name = `Slide ${cell.position}${cell.title ? ` «${cell.title}»` : ''}: ${cell.move}${
              cell.register ? (active ? ', la classe lavora' : ', la classe ascolta') : ''
            }, ${cell.minutes === null ? 'minuti non detti' : `${cell.minutes} minuti`}${
              cell.overStreak ? ', troppe mosse passive di fila' : ''
            }`;
            return (
              <li
                key={cell.slideId}
                style={{ flexGrow: Math.max(1, cell.minutes ?? 1) }}
                data-register={cell.register ?? 'none'}
                data-streak={cell.overStreak ? 'true' : undefined}
              >
                <button
                  type="button"
                  aria-label={name}
                  title={name}
                  aria-current={cell.slideId === selectedId ? 'true' : undefined}
                  onClick={() => onSelect(cell.slideId)}
                >
                  <span aria-hidden="true">
                    {cell.position}
                    {active ? '▴' : ''}
                    {cell.overStreak ? '!' : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="muted">Il ritmo comparirà con le prime slide.</p>
      )}
      <p className="muted scrivi-legend">
        ▴ la classe lavora (mossa attiva) · senza segno la classe ascolta · ! troppe mosse passive
        di fila
      </p>
      {rhythm.warnings.map((w) => (
        <p key={w} className="scrivi-warning">
          {w}
        </p>
      ))}
    </div>
  );
}
