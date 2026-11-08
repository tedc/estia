/**
 * The signature sheet of the day's substitutions, as the school keeps it at the front desk: who is
 * absent, the class, the hour (counted from the first: 1ª, 2ª…), who substitutes, a box to sign.
 * Hours not yet given keep the name empty, to write by hand. Hours solved without a substitute say
 * how (SUB-6), and below the rows the classes that enter later or leave earlier, with the hour,
 * for the front desk. Only names, classes and hours: never why someone is absent (it may be health
 * data). Between paper and register (SUB-7): a row already signed in the register (or marked as
 * signed on paper) says so in the box, so on paper signs only who has not; when the school uses
 * only the register the sheet is a list for the front desk, without the column.
 */
export interface SheetRow {
  absent: string;
  className: string;
  slot: number;
  /** Empty: not given yet (or solved without a substitute, see `kind`). */
  substitute: string;
  /** The plesso of the class; `null` when the school has none or the class has none. */
  campus: string | null;
  /**
   * How the hour was given: a substitution (the default), an anticipation, or no substitute at
   * all because the class enters later or leaves earlier.
   */
  kind?: 'cover' | 'anticipation' | 'late_entry' | 'early_exit';
  /**
   * Where the substitution stands, as the API says (SUB-7): `seen` and `signed` are `register`,
   * `paper` or null; `signOnSheet` whether the paper still wants the signature. Absent: no
   * substitution yet, the box is to sign.
   */
  progress?: { seen: string | null; signed: string | null; signOnSheet: boolean };
}

/** A class that enters later or leaves earlier that day. */
export interface ClassChangeRow {
  className: string;
  campus: string | null;
  kind: 'late_entry' | 'early_exit';
  /** The hour the class enters at, or the last hour before it leaves (0: no lesson). */
  atSlot: number;
}

export interface Sheet {
  campus: string | null;
  rows: SheetRow[];
  changes: ClassChangeRow[];
}

/** What the «in sostituzione» column says. */
export function substituteText(row: SheetRow): string {
  if (row.kind === 'late_entry') return 'entrata posticipata';
  if (row.kind === 'early_exit') return 'uscita anticipata';
  if (row.kind === 'anticipation') return `${row.substitute} (anticipo)`;
  return row.substitute;
}

/**
 * What the signature box says: empty while the paper wants the signature, else where it was done
 * («firmata nel registro», «vista nel registro», «firmata sul foglio»).
 */
export function signatureText(row: SheetRow): string {
  const p = row.progress;
  if (!p || p.signOnSheet) return '';
  if (p.signed === 'register') return 'firmata nel registro';
  if (p.signed === 'paper' || p.seen === 'paper') return 'firmata sul foglio';
  if (p.seen === 'register') return 'vista nel registro';
  return '';
}

/** What the front desk reads: «4ª B entra alla 2ª ora», «5ª A esce dopo la 4ª ora». */
export function changeText(change: ClassChangeRow): string {
  if (change.atSlot === 0) return `${change.className} non ha lezione`;
  return change.kind === 'late_entry'
    ? `${change.className} entra alla ${change.atSlot}ª ora`
    : `${change.className} esce dopo la ${change.atSlot}ª ora`;
}

const byCampus = (a: string | null, b: string | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a.localeCompare(b, 'it');

/**
 * One sheet per plesso (in name order, the classes without one last), rows by absent and hour,
 * the classes that enter later first, then those that leave earlier, by hour.
 */
export function signatureSheets(
  rows: readonly SheetRow[],
  changes: readonly ClassChangeRow[] = [],
): Sheet[] {
  const campuses = [...new Set([...rows.map((r) => r.campus), ...changes.map((c) => c.campus)])];
  return campuses.sort(byCampus).map((campus) => ({
    campus,
    rows: rows
      .filter((r) => r.campus === campus)
      .sort(
        (a, b) =>
          a.absent.localeCompare(b.absent, 'it') ||
          a.slot - b.slot ||
          a.className.localeCompare(b.className, 'it'),
      ),
    changes: changes
      .filter((c) => c.campus === campus)
      .sort(
        (a, b) =>
          b.kind.localeCompare(a.kind) ||
          a.atSlot - b.atSlot ||
          a.className.localeCompare(b.className, 'it'),
      ),
  }));
}

/** The heading of a sheet: «Supplenze · giovedì 5 novembre · Plesso Centrale». */
export function sheetTitle(day: string, campus: string | null): string {
  return ['Supplenze', day, campus ? `Plesso ${campus}` : null].filter(Boolean).join(' · ');
}

/** The same sheets as text, for a message or an email. */
export function sheetText(day: string, sheets: readonly Sheet[]): string {
  return sheets
    .map((s) =>
      [
        sheetTitle(day, s.campus),
        ...s.rows.map((r) => {
          const done = signatureText(r);
          return `${r.absent} · ${r.className} · ${r.slot}ª ora → ${substituteText(r) || 'da assegnare'}${done ? ` (${done})` : ''}`;
        }),
        ...(s.changes.length
          ? ['Entrate e uscite delle classi:', ...s.changes.map((c) => `- ${changeText(c)}`)]
          : []),
      ].join('\n'),
    )
    .join('\n\n');
}
