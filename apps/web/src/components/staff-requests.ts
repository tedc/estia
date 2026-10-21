import type { StaffRequest } from '@registro/contracts';
import { formatDate, ordinal } from '@/lib/format';

/** Colour of a request's state: amber waiting, green granted, red refused. */
export const STATUS_TONE: Record<string, string> = {
  pending: 'amber',
  approved: 'green',
  recorded: 'green',
  rejected: 'red',
};

/** When the request is: a day, a range, or some hours of one day. */
export function periodOf(r: StaffRequest): string {
  const days =
    r.startsOn === r.endsOn
      ? formatDate(r.startsOn)
      : `dal ${formatDate(r.startsOn)} al ${formatDate(r.endsOn)}`;
  const hours = r.fromSlot
    ? `, ${ordinal(r.fromSlot)}${r.toSlot && r.toSlot !== r.fromSlot ? `–${ordinal(r.toSlot)}` : ''} ora`
    : '';
  return `${days}${hours}${r.minutes ? `, ${r.minutes} minuti` : ''}`;
}
