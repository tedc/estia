import type { Exercise, FillExercise, TestPaper } from './model';

export type FillSegment =
  | { kind: 'text'; value: string }
  | { kind: 'blank'; index: number; answers: string[] };

/** The text of a «completa» in pieces: `[[word|other]]` is a blank with its accepted answers. */
export function parseFill(text: string): FillSegment[] {
  const out: FillSegment[] = [];
  const re = /\[\[([^\]]*)\]\]/g;
  let last = 0;
  let index = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ kind: 'text', value: text.slice(last, m.index) });
    const answers = (m[1] ?? '')
      .split('|')
      .map((a) => a.trim())
      .filter(Boolean);
    out.push({ kind: 'blank', index: index++, answers });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', value: text.slice(last) });
  return out;
}

export function blanksOf(exercise: FillExercise): string[][] {
  return parseFill(exercise.text).flatMap((s) => (s.kind === 'blank' ? [s.answers] : []));
}

/**
 * How many answers an exercise has that are right or wrong on their own: each one is worth an
 * equal share of the points. Open answers and calculations have none: the teacher gives points.
 */
export function itemCount(exercise: Exercise): number {
  switch (exercise.kind) {
    case 'choice':
      return 1;
    case 'true_false':
      return exercise.statements.length;
    case 'fill':
      return blanksOf(exercise).length;
    case 'match':
      return exercise.pairs.length;
    case 'order':
      return exercise.items.length;
    case 'open':
    case 'formula':
      return 0;
  }
}

/** Whether the tool corrects it from the answers (closed) or the teacher gives the points (open). */
export function isAutoCorrected(exercise: Exercise): boolean {
  return itemCount(exercise) > 0;
}

/** Points to the hundredth: a sheet never shows 0.3333. */
export function roundPoints(points: number): number {
  return Math.round(points * 100) / 100;
}

export function paperMaxPoints(paper: TestPaper): number {
  return roundPoints(
    paper.sections.reduce((sum, s) => sum + s.exercises.reduce((t, e) => t + e.points, 0), 0),
  );
}

export type PaperProblem = { exerciseId: string | null; message: string };

/**
 * What would make the paper wrong to print or to correct, in the teacher's words: an option
 * marked right that does not exist, a blank with no answer, an exercise with no points.
 */
export function problemsOf(paper: TestPaper): PaperProblem[] {
  const out: PaperProblem[] = [];
  if (!paper.header.title.trim()) out.push({ exerciseId: null, message: 'Manca il titolo.' });
  let count = 0;
  for (const s of paper.sections)
    for (const e of s.exercises) {
      count++;
      const say = (message: string) =>
        out.push({ exerciseId: e.id, message: `Esercizio ${count}: ${message}` });
      if (!e.prompt.trim() && e.kind !== 'fill') say('manca la consegna.');
      if (!(e.points > 0)) say('servono dei punti.');
      if (e.kind === 'choice') {
        // «Solo le lettere»: the options are on the board, an empty text is still a letter.
        const filled = e.lettersOnly ? e.options.length : e.options.filter((o) => o.trim()).length;
        if (filled < 2) say('servono almeno due opzioni.');
        if (e.correct.length === 0) say('segna la risposta giusta.');
        if (!e.lettersOnly && e.correct.some((i) => !e.options[i]?.trim()))
          say('la risposta giusta è vuota.');
      }
      if (e.kind === 'true_false' && e.statements.some((x) => !x.text.trim()))
        say('una delle affermazioni è vuota.');
      if (e.kind === 'fill') {
        const blanks = blanksOf(e);
        if (blanks.length === 0) say('scrivi le lacune fra doppie quadre, come [[parola]].');
        if (blanks.some((b) => b.length === 0)) say('una lacuna non ha la risposta.');
      }
      if (e.kind === 'match' && e.pairs.some((p) => !p.left.trim() || !p.right.trim()))
        say('una coppia è incompleta.');
      if (e.kind === 'order' && e.items.some((x) => !x.text.trim())) say('un elemento è vuoto.');
    }
  if (count === 0) out.push({ exerciseId: null, message: 'La prova non ha esercizi.' });
  return out;
}
