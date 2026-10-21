// The minutes of a session are one text for the API; the web writes them point by point of the
// agenda, with a heading per point, and reads them back the same way. Only presentation: the
// version, the approval and who may write stay with the API.

export interface AgendaItem {
  id: string;
  position: number;
  title: string;
}

/** «## 2. Andamento didattico» then the text of the point, for every point with some text. */
export function minutesText(agenda: AgendaItem[], notes: Record<string, string>): string {
  return [...agenda]
    .sort((a, b) => a.position - b.position)
    .filter((item) => notes[item.id]?.trim())
    .map((item) => `## ${item.position}. ${item.title}\n\n${notes[item.id]?.trim()}`)
    .join('\n\n');
}

/**
 * The text of each point from minutes written with `minutesText`. Text before the first heading,
 * or minutes written elsewhere without headings, go to the first point.
 */
export function splitMinutes(text: string, agenda: AgendaItem[]): Record<string, string> {
  const out: Record<string, string> = {};
  const first = [...agenda].sort((a, b) => a.position - b.position)[0];
  if (!text.trim() || !first) return out;
  const parts = text.split(/^## (\d+)\. .*$/m);
  // parts = [before, position, body, position, body, …]
  const before = parts[0]?.trim();
  if (before) out[first.id] = before;
  for (let i = 1; i < parts.length; i += 2) {
    const item = agenda.find((a) => a.position === Number(parts[i]));
    const body = parts[i + 1]?.trim() ?? '';
    if (item) out[item.id] = out[item.id] ? `${out[item.id]}\n\n${body}` : body;
    else out[first.id] = out[first.id] ? `${out[first.id]}\n\n${body}` : body;
  }
  return out;
}
