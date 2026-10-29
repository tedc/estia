/**
 * The signature sheet of the day's substitutions, as the school keeps it at the front desk: who is
 * absent, the class, the hour (counted from the first: 1ª, 2ª…), who substitutes, a box to sign.
 * Hours not yet given keep the name empty, to write by hand. Only names, classes and hours: never
 * why someone is absent (it may be health data).
 */
export interface SheetRow {
  absent: string;
  className: string;
  slot: number;
  /** Empty: not given yet. */
  substitute: string;
  /** The plesso of the class; `null` when the school has none or the class has none. */
  campus: string | null;
}

export interface Sheet {
  campus: string | null;
  rows: SheetRow[];
}

/** One sheet per plesso (in name order, the classes without one last), rows by absent and hour. */
export function signatureSheets(rows: readonly SheetRow[]): Sheet[] {
  const byCampus = new Map<string | null, SheetRow[]>();
  for (const r of rows) byCampus.set(r.campus, [...(byCampus.get(r.campus) ?? []), r]);
  return [...byCampus.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b, 'it')))
    .map(([campus, list]) => ({
      campus,
      rows: [...list].sort(
        (a, b) =>
          a.absent.localeCompare(b.absent, 'it') ||
          a.slot - b.slot ||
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
        ...s.rows.map(
          (r) =>
            `${r.absent} · ${r.className} · ${r.slot}ª ora → ${r.substitute || 'da assegnare'}`,
        ),
      ].join('\n'),
    )
    .join('\n\n');
}
