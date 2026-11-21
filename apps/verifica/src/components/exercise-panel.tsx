'use client';

import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from '@phosphor-icons/react';
import {
  ANSWER_SPACES,
  type AnswerSpace,
  EXERCISE_KIND_LABELS,
  type Exercise,
  letterOf,
} from '@registro/test-paper';
import { Checkbox, SelectField } from '@registro/ui/fields';
import { type ReactNode, useId } from 'react';
import { FormulaEditor } from './formula-editor';

const SPACE_LABELS: Record<AnswerSpace, string> = {
  lines: 'A righe',
  grid: 'A quadretti',
  blank: 'Spazio bianco',
};

function Text({
  label,
  value,
  onChange,
  rows,
  hint,
  max = 2000,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  hint?: ReactNode;
  max?: number;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {rows ? (
        <textarea
          id={id}
          rows={rows}
          value={value}
          maxLength={max}
          aria-describedby={hintId}
          onChange={(e) => onChange(e.currentTarget.value)}
        />
      ) : (
        <input
          id={id}
          value={value}
          maxLength={max}
          aria-describedby={hintId}
          onChange={(e) => onChange(e.currentTarget.value)}
        />
      )}
      {hint ? (
        <span id={hintId} className="f-hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
}) {
  return (
    <label className="field field-number">
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber;
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
      />
    </label>
  );
}

/** A list of rows the teacher adds, removes and moves: options, statements, pairs, steps. */
function Rows<T>({
  legend,
  items,
  render,
  onChange,
  make,
  min,
  max,
  addLabel,
}: {
  legend: string;
  items: T[];
  render: (item: T, i: number, set: (next: T) => void) => ReactNode;
  onChange: (items: T[]) => void;
  make: () => T;
  min: number;
  max: number;
  addLabel: string;
}) {
  const move = (i: number, by: number) => {
    const next = [...items];
    const [x] = next.splice(i, 1);
    next.splice(i + by, 0, x as T);
    onChange(next);
  };
  return (
    <fieldset className="ep-rows">
      <legend>{legend}</legend>
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id of their own (options).
        <div className="ep-row" key={i}>
          {render(item, i, (next) => onChange(items.map((x, j) => (j === i ? next : x))))}
          <div className="ep-row-actions">
            <button
              type="button"
              className="btn ghost small icon"
              aria-label={`Sposta su la riga ${i + 1}`}
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              <ArrowUpIcon size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn ghost small icon"
              aria-label={`Togli la riga ${i + 1}`}
              disabled={items.length <= min}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              <TrashIcon size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
      {items.length < max ? (
        <button
          type="button"
          className="btn small line"
          onClick={() => onChange([...items, make()])}
        >
          <PlusIcon size={14} aria-hidden="true" /> {addLabel}
        </button>
      ) : null}
    </fieldset>
  );
}

function KindEditor({
  exercise: e,
  onChange,
  newItemId,
}: {
  exercise: Exercise;
  onChange: (e: Exercise) => void;
  newItemId: () => string;
}) {
  switch (e.kind) {
    case 'choice':
      return (
        <>
          <Rows
            legend="Opzioni (spunta quella giusta)"
            items={e.options.map((text, i) => ({ text, right: e.correct.includes(i) }))}
            min={2}
            max={8}
            addLabel="Aggiungi un’opzione"
            make={() => ({ text: '', right: false })}
            onChange={(rows) =>
              onChange({
                ...e,
                options: rows.map((r) => r.text),
                correct: rows.flatMap((r, i) => (r.right ? [i] : [])),
              })
            }
            render={(row, i, set) => (
              <>
                <Checkbox checked={row.right} onChange={(right) => set({ ...row, right })}>
                  <span className="sr-only">Giusta: opzione </span>
                  {letterOf(i)}
                </Checkbox>
                <input
                  className="input"
                  aria-label={`Opzione ${letterOf(i)}`}
                  value={row.text}
                  maxLength={1000}
                  onChange={(ev) => set({ ...row, text: ev.currentTarget.value })}
                />
              </>
            )}
          />
          <Checkbox
            checked={e.lettersOnly}
            onChange={(lettersOnly) => onChange({ ...e, lettersOnly })}
          >
            Solo le lettere sul foglio (le opzioni le leggi o le mostri alla LIM). La fila B e la
            semplificata non cambiano questo esercizio: stesse lettere, stessa chiave.
          </Checkbox>
        </>
      );
    case 'true_false':
      return (
        <Rows
          legend="Affermazioni"
          items={e.statements}
          min={1}
          max={20}
          addLabel="Aggiungi un’affermazione"
          make={() => ({ id: newItemId(), text: '', answer: true })}
          onChange={(statements) => onChange({ ...e, statements })}
          render={(s, i, set) => (
            <>
              <input
                className="input"
                aria-label={`Affermazione ${i + 1}`}
                value={s.text}
                maxLength={1000}
                onChange={(ev) => set({ ...s, text: ev.currentTarget.value })}
              />
              <fieldset className="tabs ep-vf">
                <legend className="sr-only">Affermazione {i + 1}: vera o falsa</legend>
                <button
                  type="button"
                  aria-pressed={s.answer}
                  onClick={() => set({ ...s, answer: true })}
                >
                  V
                </button>
                <button
                  type="button"
                  aria-pressed={!s.answer}
                  onClick={() => set({ ...s, answer: false })}
                >
                  F
                </button>
              </fieldset>
            </>
          )}
        />
      );
    case 'fill':
      return (
        <>
          <Text
            label="Testo con le lacune"
            rows={5}
            value={e.text}
            onChange={(text) => onChange({ ...e, text })}
            hint="Le parole da completare fra doppie quadre: [[spazio]]; più risposte giuste con la barra: [[m/s|metri al secondo]]."
          />
          <Checkbox checked={e.wordBank} onChange={(wordBank) => onChange({ ...e, wordBank })}>
            Le parole fra cui scegliere, in un riquadro (sempre nella versione semplificata)
          </Checkbox>
          {e.wordBank ? (
            <Text
              label="Parole in più, per confondere (separate da virgola)"
              value={e.distractors.join(', ')}
              onChange={(v) =>
                onChange({
                  ...e,
                  distractors: v
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean)
                    .slice(0, 30),
                })
              }
            />
          ) : null}
        </>
      );
    case 'match':
      return (
        <Rows
          legend="Coppie (a destra si mescolano sul foglio)"
          items={e.pairs}
          min={2}
          max={12}
          addLabel="Aggiungi una coppia"
          make={() => ({ id: newItemId(), left: '', right: '' })}
          onChange={(pairs) => onChange({ ...e, pairs })}
          render={(p, i, set) => (
            <>
              <input
                className="input"
                aria-label={`Coppia ${i + 1}, a sinistra`}
                value={p.left}
                maxLength={1000}
                onChange={(ev) => set({ ...p, left: ev.currentTarget.value })}
              />
              <input
                className="input"
                aria-label={`Coppia ${i + 1}, a destra`}
                value={p.right}
                maxLength={1000}
                onChange={(ev) => set({ ...p, right: ev.currentTarget.value })}
              />
            </>
          )}
        />
      );
    case 'order':
      return (
        <Rows
          legend="Elementi nell’ordine giusto (sul foglio si mescolano)"
          items={e.items}
          min={2}
          max={12}
          addLabel="Aggiungi un elemento"
          make={() => ({ id: newItemId(), text: '' })}
          onChange={(items) => onChange({ ...e, items })}
          render={(x, i, set) => (
            <input
              className="input"
              aria-label={`Elemento ${i + 1}`}
              value={x.text}
              maxLength={1000}
              onChange={(ev) => set({ ...x, text: ev.currentTarget.value })}
            />
          )}
        />
      );
    case 'open':
    case 'formula':
      return (
        <>
          {e.kind === 'formula' ? (
            <>
              <FormulaEditor
                label="Formula sul foglio"
                value={e.expression}
                onChange={(expression) => onChange({ ...e, expression })}
              />
              <FormulaEditor
                label="Soluzione (solo nel correttore)"
                value={e.solution}
                onChange={(solution) => onChange({ ...e, solution })}
              />
            </>
          ) : (
            <Text
              label="Che cosa deve dire la risposta (solo nel correttore)"
              rows={3}
              value={e.expected}
              onChange={(expected) => onChange({ ...e, expected })}
            />
          )}
          <div className="ep-inline">
            <NumberInput
              label="Righe per rispondere"
              value={e.lines}
              min={0}
              max={40}
              onChange={(lines) => onChange({ ...e, lines })}
            />
            <SelectField
              label="Spazio"
              value={e.space}
              options={ANSWER_SPACES.map((s) => [s, SPACE_LABELS[s]] as const)}
              onChange={(space) => onChange({ ...e, space })}
            />
          </div>
        </>
      );
  }
}

export function ExercisePanel({
  exercise,
  number,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
  onClose,
  newItemId,
  first,
  last,
}: {
  exercise: Exercise;
  number: number;
  onChange: (e: Exercise) => void;
  onMove: (by: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
  newItemId: () => string;
  first: boolean;
  last: boolean;
}) {
  return (
    <section className="ep" aria-labelledby="ep-title">
      <div className="ep-head">
        <h2 id="ep-title" tabIndex={-1}>
          Esercizio {number} <span className="muted">· {EXERCISE_KIND_LABELS[exercise.kind]}</span>
        </h2>
        <button
          type="button"
          className="btn ghost small icon"
          aria-label="Chiudi il pannello dell’esercizio"
          onClick={onClose}
        >
          <XIcon size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="ep-tools">
        <button
          type="button"
          className="btn small line"
          disabled={first}
          onClick={() => onMove(-1)}
        >
          <ArrowUpIcon size={14} aria-hidden="true" /> Su
        </button>
        <button type="button" className="btn small line" disabled={last} onClick={() => onMove(1)}>
          <ArrowDownIcon size={14} aria-hidden="true" /> Giù
        </button>
        <button type="button" className="btn small line" onClick={onDuplicate}>
          <CopyIcon size={14} aria-hidden="true" /> Duplica
        </button>
        <button type="button" className="btn small danger" onClick={onDelete}>
          <TrashIcon size={14} aria-hidden="true" /> Elimina
        </button>
      </div>
      <Text
        label={exercise.kind === 'fill' ? 'Consegna (facoltativa)' : 'Consegna'}
        rows={3}
        value={exercise.prompt}
        onChange={(prompt) => onChange({ ...exercise, prompt })}
        hint="Grassetto con **parola**, una formula fra dollari: $x^2$."
      />
      <NumberInput
        label="Punti"
        value={exercise.points}
        min={0}
        max={100}
        step={0.5}
        onChange={(points) => onChange({ ...exercise, points })}
      />
      <KindEditor exercise={exercise} onChange={onChange} newItemId={newItemId} />
      <fieldset className="ep-rows">
        <legend>Versione semplificata</legend>
        <Checkbox
          checked={exercise.omitInSimplified}
          onChange={(omitInSimplified) => onChange({ ...exercise, omitInSimplified })}
        >
          Togli dalla versione semplificata
        </Checkbox>
        {exercise.omitInSimplified ? null : (
          <Text
            label="Aiuto, solo nella versione semplificata"
            value={exercise.simplifiedHint}
            max={500}
            onChange={(simplifiedHint) => onChange({ ...exercise, simplifiedHint })}
          />
        )}
      </fieldset>
    </section>
  );
}
