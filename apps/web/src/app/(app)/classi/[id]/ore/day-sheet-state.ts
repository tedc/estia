import type { DaySheetHour } from '@registro/contracts';
import { signedInRegisterText } from '@/components/print-sheet';
import { dateOfInstant, formatDate } from '@/lib/format';

/** «firmata sul foglio, registrata il 08/11/2026»: an hour the office recorded from the sheet. */
export function paperText(at: string): string {
  return `firmata sul foglio, registrata il ${formatDate(dateOfInstant(at))}`;
}

/** What an hour's state says, on screen and on the printed sheet. */
export function stateOf(h: DaySheetHour): { text: string; tone: 'green' | 'amber' | 'ink' } {
  if (h.progress.where === 'register' && h.registerSignedAt)
    return { text: signedInRegisterText(h.registerSignedAt), tone: 'green' };
  if (h.progress.where === 'paper' && h.paperSignature)
    return { text: paperText(h.paperSignature.recordedAt), tone: 'green' };
  return {
    text: 'da firmare',
    tone: h.progress.askInRegister || h.progress.signOnPaper ? 'amber' : 'ink',
  };
}
