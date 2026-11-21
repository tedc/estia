/**
 * A date typed or filled in by the browser in a plain text field (`autocomplete="bday"`), as
 * `YYYY-MM-DD`: «14/03/1990», «14-3-1990», «14.03.1990» or «1990-03-14». `null` when it is not a
 * real date (31/02, a missing year).
 */
export function parseTypedDate(text: string): string | null {
  const t = text.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const it = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/.exec(t);
  const [y, m, d] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : it
      ? [Number(it[3]), Number(it[2]), Number(it[1])]
      : [0, 0, 0];
  if (!y || m < 1 || m > 12 || d < 1) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
