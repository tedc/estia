'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { linesOf } from '../../editor/edit';

/**
 * The native controls of the editor in the `.field` look of packages/ui (controls.css): a label tied to
 * its control, a hint read with it, an id from `editor/fields.ts`, so «Da sistemare» can bring the focus
 * to it. Native on purpose: every one takes the focus by id and posts a plain string.
 */

type Base = {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
};

function Hint({ id, hint }: { id: string; hint?: ReactNode }) {
  return hint ? (
    <span className="f-hint" id={`${id}-hint`}>
      {hint}
    </span>
  ) : null;
}

export function TextInput({
  id,
  label,
  hint,
  required,
  className,
  value,
  onChange,
  type = 'text',
  placeholder,
}: Base & {
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'url';
  placeholder?: string;
}) {
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
      <Hint id={id} hint={hint} />
    </div>
  );
}

export function NumberInput({
  id,
  label,
  hint,
  className,
  value,
  onChange,
  min = 0,
  max,
}: Base & {
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={value ?? ''}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => {
          const text = e.currentTarget.value.trim();
          const n = Number(text);
          onChange(text === '' || !Number.isFinite(n) ? null : Math.max(min, Math.round(n)));
        }}
      />
      <Hint id={id} hint={hint} />
    </div>
  );
}

export function AreaInput({
  id,
  label,
  hint,
  required,
  className,
  value,
  onChange,
  rows = 3,
}: Base & { value: string; onChange: (value: string) => void; rows?: number }) {
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        required={required}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
      <Hint id={id} hint={hint} />
    </div>
  );
}

/**
 * A list written one item per line. The text stays as typed (an empty line while writing the next
 * item), the list gets only the full lines. Give it a `key` of the slide: another slide, another text.
 */
export function LinesInput({
  id,
  label,
  hint,
  className,
  value,
  onChange,
  rows = 3,
}: Base & { value: readonly string[]; onChange: (value: string[]) => void; rows?: number }) {
  const [text, setText] = useState(() => value.join('\n'));
  // A list changed elsewhere (a file opened, a slide put back): the text follows it. While typing
  // the lines are the same, so an empty line being written stays.
  const joined = value.join('\n');
  useEffect(() => {
    setText((old) => (linesOf(old).join('\n') === joined ? old : joined));
  }, [joined]);
  return (
    <AreaInput
      id={id}
      label={label}
      hint={hint ?? 'Una voce per riga.'}
      className={className}
      rows={rows}
      value={text}
      onChange={(next) => {
        setText(next);
        onChange(linesOf(next));
      }}
    />
  );
}

/** A choice; a value a newer tool wrote, unknown here, stays and is said so. */
export function ChoiceInput<T extends string>({
  id,
  label,
  hint,
  className,
  value,
  options,
  empty,
  onChange,
}: Base & {
  value: string | null;
  options: readonly (readonly [T, string])[];
  /** The label of «no value», when the field may stay empty. */
  empty?: string;
  onChange: (value: T | null) => void;
}) {
  const known = value === null || value === '' || options.some(([v]) => v === value);
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value ?? ''}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => {
          const v = e.currentTarget.value;
          onChange(v === '' ? null : (v as T));
        }}
      >
        {empty !== undefined || value === null || value === '' ? (
          <option value="">{empty ?? '—'}</option>
        ) : null}
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
        {known ? null : <option value={value ?? ''}>{`${value} (valore sconosciuto)`}</option>}
      </select>
      <Hint id={id} hint={hint} />
    </div>
  );
}

export function CheckInput({
  id,
  label,
  hint,
  checked,
  onChange,
}: Omit<Base, 'required'> & { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="scrivi-check">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
      <label htmlFor={id}>{label}</label>
      <Hint id={id} hint={hint} />
    </div>
  );
}
