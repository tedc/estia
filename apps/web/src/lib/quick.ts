// Reads a quick command typed in the palette, e.g. «neri assente», «verdi 6½ orale»,
// «gialli entra 9:20». Only understands the words: what is allowed is the API's business.

export interface QuickPerson {
  id: string;
  givenName: string;
  familyName: string;
}

export type QuickAction =
  | { kind: 'absent' }
  | { kind: 'present' }
  | { kind: 'late'; clock: string | null }
  | { kind: 'exit'; clock: string | null }
  | { kind: 'grade'; written: string; gradeKind: 'written' | 'oral' | 'practical' | 'graphic' };

export interface QuickCommand {
  person: QuickPerson;
  action: QuickAction;
}

const GRADE = /^(10|[1-9])([+-]|½|\.5|,5)?$|^(10|[1-9])\/(10|[1-9])$/;
const CLOCK = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;
const KINDS: Record<string, 'written' | 'oral' | 'practical' | 'graphic'> = {
  scritto: 'written',
  scritta: 'written',
  orale: 'oral',
  pratico: 'practical',
  pratica: 'practical',
  grafico: 'graphic',
  grafica: 'graphic',
};

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** The people whose name matches every name word of the query. */
function matchPeople(words: string[], people: QuickPerson[]): QuickPerson[] {
  if (words.length === 0) return [];
  return people.filter((p) => {
    const names = [fold(p.familyName), fold(p.givenName)];
    return words.every((w) => names.some((n) => n.startsWith(w)));
  });
}

export function parseQuick(query: string, people: QuickPerson[]): QuickCommand[] {
  const words = fold(query).trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [];
  let action: QuickAction | null = null;
  const nameWords: string[] = [];
  let clock: string | null = null;
  let gradeKind: 'written' | 'oral' | 'practical' | 'graphic' = 'oral';
  let verb: 'absent' | 'present' | 'late' | 'exit' | null = null;
  let grade: string | null = null;
  for (const w of words) {
    const c = CLOCK.exec(w);
    if (c) {
      clock = `${(c[1] ?? '').padStart(2, '0')}:${c[2]}`;
      continue;
    }
    if (GRADE.test(w)) {
      grade = w.replace(/\.5|,5/, '½');
      continue;
    }
    if (KINDS[w]) {
      gradeKind = KINDS[w];
      continue;
    }
    if (['assente', 'assenza', 'a'].includes(w)) verb = 'absent';
    else if (['presente', 'p'].includes(w)) verb = 'present';
    else if (['ritardo', 'entra', 'entrata', 'entrato'].includes(w)) verb = 'late';
    else if (['esce', 'uscita', 'uscito', 'esco'].includes(w)) verb = 'exit';
    else nameWords.push(w);
  }
  if (verb === 'absent') action = { kind: 'absent' };
  else if (verb === 'present') action = { kind: 'present' };
  else if (verb === 'late') action = { kind: 'late', clock };
  else if (verb === 'exit') action = { kind: 'exit', clock };
  else if (grade) action = { kind: 'grade', written: grade, gradeKind };
  if (!action) return [];
  const found = matchPeople(nameWords, people);
  const chosen = action;
  return found.slice(0, 5).map((person) => ({ person, action: chosen }));
}

export function describeQuick(command: QuickCommand, kindLabels: Record<string, string>): string {
  const who = `${command.person.familyName} ${command.person.givenName}`;
  const a = command.action;
  switch (a.kind) {
    case 'absent':
      return `${who}: assente`;
    case 'present':
      return `${who}: presente`;
    case 'late':
      return `${who}: entrata posticipata${a.clock ? ` alle ${a.clock}` : ''}`;
    case 'exit':
      return `${who}: uscita anticipata${a.clock ? ` alle ${a.clock}` : ''}`;
    case 'grade':
      return `${who}: voto ${a.written}, ${(kindLabels[a.gradeKind] ?? '').toLowerCase()}`;
  }
}
