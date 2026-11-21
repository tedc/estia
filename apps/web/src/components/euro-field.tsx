'use client';

import { useId } from 'react';
import { parseEuro } from '@/lib/format';

/**
 * What is wrong with an amount typed in euro, or `null` when it is fine (A11Y-10): «1.234,50»,
 * «12,5» and «18» are fine; the message says how to write it.
 */
export function euroError(text: string, { required = false } = {}): string | null {
  const t = text.trim();
  if (t === '') return required ? 'Scrivi l’importo, in euro: per esempio 12,50.' : null;
  const cents = parseEuro(t);
  if (cents === null) return 'Importo non valido: scrivi in euro, per esempio 12,50.';
  if (cents <= 0) return 'L’importo deve essere più di zero.';
  return null;
}

/**
 * An amount in euro: a visible help on how to write it, linked to the field, and the error on
 * the field itself (WCAG 3.3.1, 3.3.2). The value is read with `parseEuro`.
 */
export function EuroField({
  label,
  name,
  required = false,
  error,
  defaultValue,
  onInput,
}: {
  label: string;
  name: string;
  required?: boolean;
  error: string | null;
  defaultValue?: string;
  /** Called while typing: the page clears the error once the person corrects it. */
  onInput?: () => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        required={required}
        inputMode="decimal"
        autoComplete="off"
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
        onInput={onInput}
      />
      <span id={`${id}-help`} className="f-hint">
        in euro, per esempio 12,50
      </span>
      {error ? (
        <span id={`${id}-error`} className="f-error">
          {error}
        </span>
      ) : null}
    </div>
  );
}
