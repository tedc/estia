import { todayInItaly } from './access';
import { badRequest } from './api-errors';

const MAX_RANGE_DAYS = 366;

/** `date` (YYYY-MM-DD) moved by a number of days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Defaults to today; refuses inverted or unbounded ranges. */
export function dateRange(
  from: string | undefined,
  to: string | undefined,
): { from: string; to: string } {
  const end = to ?? todayInItaly();
  const start = from ?? end;
  if (start > end) throw badRequest('invalid_range', '`from` deve precedere `to`.');
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  if (days > MAX_RANGE_DAYS) throw badRequest('range_too_long', 'Intervallo massimo: un anno.');
  return { from: start, to: end };
}
