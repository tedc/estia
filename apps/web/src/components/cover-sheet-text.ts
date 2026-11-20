import type { CoverSheet, CoverSheetHour } from '@registro/contracts';

/**
 * How the day's cover sheet of the collaboratori scolastici reads (SUB-9): the hours going on
 * first, then those to come, the past ones last; what each row says, without colour alone.
 */
export interface SheetSections {
  now: CoverSheetHour[];
  later: CoverSheetHour[];
  past: CoverSheetHour[];
}

/** Hours without bell times count as to come: the school did not say when they end. */
export function sheetSections(hours: readonly CoverSheetHour[]): SheetSections {
  return {
    now: hours.filter((h) => h.when === 'now'),
    later: hours.filter((h) => h.when !== 'now' && h.when !== 'past'),
    past: hours.filter((h) => h.when === 'past'),
  };
}

/** «2ª ora · 09:00–10:00», or the hour alone without bell times. */
export function hourText(hour: Pick<CoverSheetHour, 'slot' | 'startsAt' | 'endsAt'>): string {
  const slot = `${hour.slot}ª ora`;
  return hour.startsAt && hour.endsAt ? `${slot} · ${hour.startsAt}–${hour.endsAt}` : slot;
}

/** Who covers the hour, in words: also what the colour of the tag says. */
export function coverText(hour: CoverSheetHour): string {
  if (hour.status === 'covered' && hour.substituteName) return `Arriva ${hour.substituteName}`;
  if (hour.status === 'anticipation' && hour.substituteName)
    return `Anticipa ${hour.substituteName}`;
  if (hour.supervision) return `Vigilata da ${hour.supervision.name}`;
  return 'Da vigilare: nessuno ancora';
}

/** «4ª B entra alle 09:00 (2ª ora)», «5ª A esce alle 12:00 (dopo la 4ª ora)». */
export function changeText(change: CoverSheet['classChanges'][number]): string {
  if (change.atSlot === 0) return `${change.className} oggi non ha lezione`;
  const at = change.atTime ? ` alle ${change.atTime}` : '';
  return change.kind === 'late_entry'
    ? `${change.className} entra${at} (${change.atSlot}ª ora)`
    : `${change.className} esce${at} (dopo la ${change.atSlot}ª ora)`;
}

/** The same sheet as text, for a message to colleagues. */
export function sheetText(sheet: CoverSheet, day: string): string {
  return [
    ['Supplenze', day, sheet.campus ? `Plesso ${sheet.campus.name}` : null]
      .filter(Boolean)
      .join(' · '),
    ...sheet.hours.map(
      (h) => `${hourText(h)} · ${h.className}${h.room ? ` (${h.room})` : ''} → ${coverText(h)}`,
    ),
    ...(sheet.classChanges.length
      ? ['Entrate e uscite delle classi:', ...sheet.classChanges.map((c) => `- ${changeText(c)}`)]
      : []),
  ].join('\n');
}
