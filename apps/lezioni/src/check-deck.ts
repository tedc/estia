import { checkFile, type DeckCheck, presetRules } from '@registro/lesson-deck';

/**
 * The check of a presentation file for the command line (LEZ-14): the gate of the agents and of anyone
 * writing a lesson outside the tool. It prints the findings of `checkFile` (packages/lesson-deck) with the
 * line of the file: ERRORE for what is needed to publish and for a broken file, AVVISO for advice. Only
 * errors fail. No file system here (scripts/check-deck.ts reads the files): it runs in a browser too.
 */

export interface CheckDeckReport {
  /** 0 when there is no ERRORE, 1 otherwise. */
  exitCode: 0 | 1;
  errors: number;
  advice: number;
  /** The header (✓ or ✗ with the file name) and one line for each finding, errors first. */
  lines: string[];
}

export interface CheckDeckOptions {
  /** The preset whose rules check the file; the file's own `preset` otherwise. */
  preset?: string;
}

/** A syntax error of the JSON, with its line and column (from 1). */
export class JsonSyntaxError extends Error {
  constructor(
    message: string,
    readonly line: number,
    readonly column: number,
  ) {
    super(message);
  }
}

/**
 * The line of every key of an object and every element of a list, by the path the file reader uses in
 * its messages (`slides[1].images[0].ref`). Throws a `JsonSyntaxError` with the line where the JSON breaks.
 */
export function jsonLines(text: string): Map<string, number> {
  const lines = new Map<string, number>();
  let i = 0;
  let line = 1;
  let lineStart = 0;

  const fail = (what: string): never => {
    throw new JsonSyntaxError(what, line, i - lineStart + 1);
  };
  const space = () => {
    while (i < text.length) {
      const ch = text[i];
      if (ch === '\n') {
        line += 1;
        lineStart = i + 1;
      } else if (ch !== ' ' && ch !== '\t' && ch !== '\r' && ch !== '﻿') break;
      i += 1;
    }
  };
  const string = () => {
    if (text[i] !== '"') fail('atteso un testo fra virgolette');
    i += 1;
    while (i < text.length) {
      const ch = text[i] as string;
      if (ch === '"') {
        i += 1;
        return;
      }
      if (ch === '\n' || ch < ' ') fail('un testo non chiuso');
      if (ch === '\\') {
        const next = text[i + 1] ?? '';
        if (next === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6)))
            fail('una sequenza \\u sbagliata');
          i += 6;
          continue;
        }
        if (!'"\\/bfnrt'.includes(next) || next === '') fail('una sequenza \\ sbagliata');
        i += 2;
        continue;
      }
      i += 1;
    }
    fail('un testo non chiuso');
  };
  const value = (path: string) => {
    space();
    const ch = text[i];
    if (ch === '{') {
      i += 1;
      space();
      if (text[i] === '}') {
        i += 1;
        return;
      }
      for (;;) {
        space();
        const keyLine = line;
        const start = i;
        string();
        const key = JSON.parse(text.slice(start, i)) as string;
        const child = path ? `${path}.${key}` : key;
        lines.set(child, keyLine);
        space();
        if (text[i] !== ':') fail('attesi i due punti dopo la chiave');
        i += 1;
        value(child);
        space();
        if (text[i] === ',') {
          i += 1;
          continue;
        }
        if (text[i] === '}') {
          i += 1;
          return;
        }
        fail('attesa una virgola o la graffa chiusa');
      }
    }
    if (ch === '[') {
      i += 1;
      space();
      if (text[i] === ']') {
        i += 1;
        return;
      }
      for (let n = 0; ; n += 1) {
        space();
        lines.set(`${path}[${n}]`, line);
        value(`${path}[${n}]`);
        space();
        if (text[i] === ',') {
          i += 1;
          continue;
        }
        if (text[i] === ']') {
          i += 1;
          return;
        }
        fail('attesa una virgola o la quadra chiusa');
      }
    }
    if (ch === '"') return string();
    const literal = /^(true|false|null|-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?)/.exec(
      text.slice(i, i + 400),
    );
    if (!literal)
      fail(i >= text.length ? 'il file finisce a metà' : 'un valore che il JSON non conosce');
    i += (literal as RegExpExecArray)[0].length;
  };

  value('');
  space();
  if (i < text.length) fail('altro testo dopo la fine del JSON');
  return lines;
}

const parts = (...p: (string | number | null | undefined)[]) =>
  p.filter((x) => x !== null && x !== undefined && x !== '').join(' · ');

/** Checks the text of one file. `name` is only printed. */
export function checkDeckText(
  name: string,
  text: string,
  options: CheckDeckOptions = {},
): CheckDeckReport {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    let where: number | null = null;
    try {
      jsonLines(text);
    } catch (e) {
      if (e instanceof JsonSyntaxError) where = e.line;
    }
    return {
      exitCode: 1,
      errors: 1,
      advice: 0,
      lines: [
        `✗ ${name} · il file non si legge`,
        `   ERRORE  ${parts(where === null ? null : `riga ${where}`, 'file_invalid', 'Il file non è un JSON valido.')}`,
      ],
    };
  }

  let lines = new Map<string, number>();
  try {
    lines = jsonLines(text);
  } catch {
    // JSON.parse read it: only the line numbers are lost.
  }
  const filePreset =
    typeof data === 'object' && data !== null && 'preset' in data && typeof data.preset === 'string'
      ? data.preset
      : 'generic';
  const { deck, checks } = checkFile(data, presetRules(options.preset ?? filePreset));

  const lineOf = (c: DeckCheck): number | null => {
    if (c.code === 'file_invalid') return c.field ? (lines.get(c.field) ?? null) : null;
    const index =
      c.slideId === null ? -1 : (deck?.slides.findIndex((s) => s.id === c.slideId) ?? -1);
    if (index >= 0) {
      const slide = `slides[${index}]`;
      return (c.field ? lines.get(`${slide}.${c.field}`) : undefined) ?? lines.get(slide) ?? null;
    }
    return c.field ? (lines.get(c.field) ?? null) : null;
  };
  const format = (c: DeckCheck) => {
    const label = c.severity === 'needed_to_publish' ? 'ERRORE' : 'AVVISO';
    const line = lineOf(c);
    const detail =
      c.code === 'file_invalid'
        ? parts(c.code, c.message)
        : parts(c.slideId === null ? null : `slide ${c.slideId}`, c.field, c.code, c.message);
    return `   ${label}  ${parts(line === null ? null : `riga ${line}`, detail)}`;
  };

  const errors = checks.filter((c) => c.severity === 'needed_to_publish');
  const advice = checks.filter((c) => c.severity !== 'needed_to_publish');
  const ok = errors.length === 0;
  const header = deck
    ? (() => {
        const shown = deck.slides.filter((s) => !s.hidden);
        const minutes = shown.reduce((sum, s) => sum + (s.minutes ?? 0), 0);
        return parts(
          `${ok ? '✓' : '✗'} ${name}`,
          `${shown.length} slide, ${minutes}′`,
          `${errors.length} ${errors.length === 1 ? 'errore' : 'errori'}`,
          `${advice.length} ${advice.length === 1 ? 'avviso' : 'avvisi'}`,
        );
      })()
    : `✗ ${name} · il file non si legge`;

  return {
    exitCode: ok ? 0 : 1,
    errors: errors.length,
    advice: advice.length,
    lines: [header, ...errors.map(format), ...advice.map(format)],
  };
}
