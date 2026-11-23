'use client';

import { MERGE_CHOICE_LABELS, type MergeChoice, type MergeConflict } from '@registro/lesson-deck';
import { Dialog } from '@registro/ui/blocks';
import { useId } from 'react';

const REASONS: Record<string, string> = {
  both_changed: 'cambiato da tutte e due le parti',
  removed_and_changed: 'tolta da una parte, cambiata dall’altra',
  teacher_image_removed: 'una parte toglie un’immagine scelta da te',
};

/** A value of a field, short and in words: what the teacher compares. */
export function preview(value: unknown): string {
  if (value === null || value === undefined || value === '') return '(vuoto)';
  if (typeof value === 'string') return value.length > 160 ? `${value.slice(0, 160)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '(vuoto)';
    const words = value.map((v) =>
      typeof v === 'string'
        ? v
        : v && typeof v === 'object' && 'caption' in v
          ? String((v as { caption?: unknown }).caption || (v as { ref?: unknown }).ref)
          : v && typeof v === 'object' && 'title' in v
            ? String((v as { title?: unknown }).title || 'senza titolo')
            : JSON.stringify(v),
    );
    return preview(words.join(' · '));
  }
  if (typeof value === 'object' && 'title' in value)
    return preview(`slide «${String((value as { title?: unknown }).title || 'senza titolo')}»`);
  return preview(JSON.stringify(value));
}

/**
 * The same field changed on both sides (LEZ-7 point 3): nothing was written over. One question
 * per field, with the three choices of LEZ-4 where they make sense (mine, the other, both in the
 * Regia); each starts on the safe one, so «Salva con queste scelte» pressed by habit keeps the
 * teacher's work and every image the teacher picked.
 */
export function MergeDialog({
  latest,
  conflicts,
  choices,
  busy,
  onChoose,
  onSave,
  onClose,
}: {
  /** The newest version in the register. */
  latest: number | null;
  conflicts: readonly MergeConflict[];
  choices: Record<string, MergeChoice>;
  busy: boolean;
  onChoose: (id: string, choice: MergeChoice) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const id = useId();
  return (
    <Dialog title="La lezione è cambiata nel registro" onClose={onClose} wide>
      <p role="alert">
        {latest !== null
          ? `Nel frattempo è stata salvata la versione ${latest} e ${conflicts.length === 1 ? 'un campo è cambiato' : `${conflicts.length} campi sono cambiati`} anche qui.`
          : 'Nel frattempo è stata salvata un’altra versione.'}{' '}
        Il resto si unisce da solo; niente è stato sovrascritto. Scegli che cosa tenere:
      </p>
      <ol className="merge-list">
        {conflicts.map((c, k) => (
          <li key={c.id}>
            <fieldset>
              <legend>
                {c.label} <span className="muted">({REASONS[c.reason] ?? c.reason})</span>
              </legend>
              <dl className="merge-sides">
                <dt>Qui</dt>
                <dd>{preview(c.mine)}</dd>
                <dt>Nel registro</dt>
                <dd>{preview(c.theirs)}</dd>
              </dl>
              <div className="merge-choices">
                {c.choices.map((choice) => (
                  <label key={choice} className="merge-choice">
                    <input
                      type="radio"
                      name={`${id}-${k}`}
                      value={choice}
                      checked={(choices[c.id] ?? c.chosen) === choice}
                      onChange={() => onChoose(c.id, choice)}
                    />{' '}
                    {choiceLabel(choice, c)}
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="scrivi-actions">
        <button
          type="button"
          className="btn accent"
          aria-disabled={busy || undefined}
          onClick={() => (busy ? undefined : onSave())}
        >
          Salva con queste scelte
        </button>
        <button type="button" className="btn line" onClick={onClose}>
          Non ora (resta tutto in questo browser)
        </button>
      </div>
    </Dialog>
  );
}

function choiceLabel(choice: MergeChoice, c: MergeConflict): string {
  if (c.field === 'slide')
    return choice === (c.mine ? 'mine' : 'theirs') ? 'tieni la slide' : 'togli la slide';
  if (choice === 'mine') return `${MERGE_CHOICE_LABELS.mine} (qui)`;
  if (choice === 'theirs') return `${MERGE_CHOICE_LABELS.theirs} (nel registro)`;
  return MERGE_CHOICE_LABELS.both;
}
