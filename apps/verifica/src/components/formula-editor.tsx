'use client';

import { FORMULA_SYMBOLS, parseFormula } from '@registro/test-paper';
import { useId, useRef } from 'react';
import { Formula } from './rich-text';

/** The structures, with where the cursor goes after inserting (the first empty place). */
const STRUCTURES: readonly { label: string; shows: string; insert: string; cursor: number }[] = [
  { label: 'Frazione', shows: 'a/b', insert: '\\frac{}{}', cursor: 6 },
  { label: 'Potenza', shows: 'xⁿ', insert: '^{}', cursor: 2 },
  { label: 'Pedice', shows: 'xₙ', insert: '_{}', cursor: 2 },
  { label: 'Radice quadrata', shows: '√', insert: '\\sqrt{}', cursor: 6 },
  { label: 'Radice n-esima', shows: 'ⁿ√', insert: '\\sqrt[]{}', cursor: 6 },
  { label: 'Testo', shows: 'abc', insert: '\\text{}', cursor: 6 },
];

const COMMON = [
  'cdot',
  'times',
  'div',
  'pm',
  'le',
  'ge',
  'neq',
  'approx',
  'pi',
  'alpha',
  'beta',
  'Delta',
  'infty',
  'circ',
  'to',
];

/**
 * A formula written with buttons or typed: the buttons write the same small LaTeX a teacher can
 * type, the preview shows it as it will print, a mistake says where.
 */
export function FormulaEditor({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const parsed = parseFormula(value);
  const symbols = FORMULA_SYMBOLS.filter((s) => COMMON.includes(s.name));

  function insert(text: string, cursor = text.length) {
    const el = area.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + text + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + cursor, start + cursor);
    });
  }

  return (
    <div className="formula-editor">
      <label className="field" htmlFor={id}>
        {label}
      </label>
      <fieldset className="fx-palette">
        <legend className="sr-only">Inserisci nella formula: {label}</legend>
        {STRUCTURES.map((s) => (
          <button
            key={s.label}
            type="button"
            className="btn small line"
            aria-label={s.label}
            title={s.label}
            onClick={() => insert(s.insert, s.cursor)}
          >
            {s.shows}
          </button>
        ))}
        {symbols.map((s) => (
          <button
            key={s.name}
            type="button"
            className="btn small ghost"
            aria-label={`Simbolo ${s.shows}`}
            title={`\\${s.name}`}
            onClick={() => insert(`\\${s.name} `)}
          >
            {s.shows}
          </button>
        ))}
      </fieldset>
      <textarea
        id={id}
        ref={area}
        className="input fx-source"
        rows={2}
        spellCheck={false}
        value={value}
        maxLength={2000}
        aria-describedby={`${id}-preview`}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
      <div id={`${id}-preview`} className="fx-preview" aria-live="polite">
        {value.trim() === '' ? (
          <span className="muted">Anteprima della formula.</span>
        ) : parsed.ok ? (
          <Formula source={value} display />
        ) : (
          <span className="fx-error">
            {parsed.message} (al carattere {parsed.at + 1})
          </span>
        )}
      </div>
    </div>
  );
}
