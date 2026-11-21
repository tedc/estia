import { DEFAULT_GRADE_SCALE, parseGrade } from '@registro/domain';
import { describe, expect, it } from 'vitest';
import {
  buildVersion,
  type CorrectedPaper,
  emptyPaper,
  formulaToText,
  type GradeScale,
  gradeForPercent,
  gradeTable,
  gridProblems,
  newCorrectedPaper,
  newExercise,
  nextId,
  paperMaxPoints,
  parseCorrectedPaper,
  parseFill,
  parseFormula,
  parseGrid,
  parsePaper,
  problemsOf,
  proposeGrade,
  STARTING_BANDS,
  STARTING_LINEAR,
  STARTING_SCALE,
  sampleCorrections,
  samplePaper,
  scorePaper,
  splitRichText,
  versionExercises,
  writeGrade,
} from './index';

describe('points', () => {
  it('adds the points of every exercise', () => {
    expect(paperMaxPoints(samplePaper())).toBe(22);
  });

  it('reads the blanks of a «completa» with their accepted answers', () => {
    expect(parseFill('Lo [[spazio]] e il [[tempo|t]].')).toEqual([
      { kind: 'text', value: 'Lo ' },
      { kind: 'blank', index: 0, answers: ['spazio'] },
      { kind: 'text', value: ' e il ' },
      { kind: 'blank', index: 1, answers: ['tempo', 't'] },
      { kind: 'text', value: '.' },
    ]);
  });

  it('says what is wrong in the teacher’s words', () => {
    const paper = emptyPaper();
    expect(problemsOf(paper).map((p) => p.message)).toEqual([
      'Manca il titolo.',
      'La prova non ha esercizi.',
    ]);
    paper.header.title = 'Prova';
    paper.sections[0]?.exercises.push(newExercise('choice', 'e1', (n) => `i${n + 1}`));
    expect(problemsOf(paper).map((p) => p.message)).toContain(
      'Esercizio 1: servono almeno due opzioni.',
    );
    expect(problemsOf(samplePaper())).toEqual([]);
  });

  it('gives ids never used in the paper', () => {
    const paper = samplePaper();
    expect(nextId(paper, 'e')).toBe('e8');
    expect(nextId(paper, 'i')).toBe('i12');
    expect(nextId(paper, 's')).toBe('s3');
  });
});

describe('grading', () => {
  it('draws a line through the pass mark, to the step chosen', () => {
    expect(gradeForPercent(0, STARTING_LINEAR, STARTING_SCALE)).toBe(3);
    expect(gradeForPercent(60, STARTING_LINEAR, STARTING_SCALE)).toBe(6);
    expect(gradeForPercent(100, STARTING_LINEAR, STARTING_SCALE)).toBe(10);
    expect(gradeForPercent(80, STARTING_LINEAR, STARTING_SCALE)).toBe(8);
    expect(gradeForPercent(30, STARTING_LINEAR, STARTING_SCALE)).toBe(4.5);
  });

  it('uses bands: from a percentage, a grade', () => {
    expect(gradeForPercent(59.9, STARTING_BANDS, STARTING_SCALE)).toBe(5);
    expect(gradeForPercent(60, STARTING_BANDS, STARTING_SCALE)).toBe(6);
    expect(gradeForPercent(100, STARTING_BANDS, STARTING_SCALE)).toBe(10);
  });

  it('writes grades as teachers do, and the register reads them back the same', () => {
    expect(writeGrade(7, STARTING_SCALE)).toBe('7');
    expect(writeGrade(6.5, STARTING_SCALE)).toBe('6½');
    expect(writeGrade(6.25, STARTING_SCALE)).toBe('6+');
    expect(writeGrade(6.75, STARTING_SCALE)).toBe('7-');
    const school: GradeScale = { ...STARTING_SCALE, plusValue: 0.3, minusValue: 0.3 };
    expect(writeGrade(6.25, school)).toBe('6,25');
    expect(writeGrade(6.3, school)).toBe('6+');
    for (const scale of [STARTING_SCALE, school])
      for (let v = 1; v <= 10; v += 0.25) {
        const read = parseGrade(writeGrade(v, scale), scale);
        expect(read).toMatchObject({ ok: true, value: Math.round(v * 100) / 100 });
      }
  });

  it('starts from the register’s own scale', () => {
    expect(STARTING_SCALE).toEqual(DEFAULT_GRADE_SCALE);
  });

  it('proposes a grade from points, within the scale', () => {
    expect(proposeGrade(18, 22, STARTING_LINEAR, STARTING_SCALE)).toEqual({
      points: 18,
      maxPoints: 22,
      percent: 81.82,
      value: 8,
      written: '8',
    });
    const strict = { ...STARTING_LINEAR, minGrade: 0 } as const;
    expect(proposeGrade(0, 10, strict, STARTING_SCALE).value).toBe(1);
  });

  it('prints the table «punti → voto» in ranges', () => {
    const table = gradeTable(10, STARTING_LINEAR, STARTING_SCALE);
    expect(table[0]).toEqual({ from: 0, to: 0, written: '3' });
    expect(table.at(-1)).toEqual({ from: 10, to: 10, written: '10' });
    expect(table.find((r) => r.written === '6')).toEqual({ from: 5.5, to: 6, written: '6' });
  });

  it('checks the grid the teacher writes', () => {
    expect(gridProblems(STARTING_BANDS, STARTING_SCALE)).toEqual([]);
    expect(gridProblems(STARTING_LINEAR, STARTING_SCALE)).toEqual([]);
    expect(
      gridProblems(
        {
          kind: 'bands',
          bands: [
            { fromPercent: 10, grade: 7 },
            { fromPercent: 50, grade: 5 },
          ],
        },
        STARTING_SCALE,
      ),
    ).toEqual(['Una fascia deve partire da 0%.', 'Con più punti il voto non può scendere.']);
  });
});

describe('versions', () => {
  it('keeps the teacher’s order in row A and changes it in row B', () => {
    const paper = samplePaper();
    const a = buildVersion(paper, { row: 'A', simplified: false });
    const b = buildVersion(paper, { row: 'B', simplified: false });
    const choiceA = versionExercises(a)[0]?.choice;
    const choiceB = versionExercises(b)[0]?.choice;
    expect(choiceA?.options.map((o) => o.source)).toEqual([0, 1, 2, 3]);
    expect(choiceB?.options.map((o) => o.source)).not.toEqual([0, 1, 2, 3]);
    // The right answer follows its option.
    expect(choiceB?.options[choiceB.correct[0] ?? -1]?.text).toBe('Il newton');
    expect(versionExercises(b)[1]?.statementOrder).not.toEqual(['i1', 'i2', 'i3', 'i4']);
    expect(versionExercises(a)[3]?.rightOrder).not.toEqual(versionExercises(b)[3]?.rightOrder);
    expect(versionExercises(a)[4]?.shownOrder).not.toEqual(['i8', 'i9', 'i10', 'i11']);
  });

  it('prints the same sheet every time', () => {
    const paper = samplePaper();
    expect(buildVersion(paper, { row: 'B', simplified: false })).toEqual(
      buildVersion(samplePaper(), { row: 'B', simplified: false }),
    );
  });

  it('makes the simplified version: fewer exercises and options, the word box, the hints', () => {
    const s = buildVersion(samplePaper(), { row: 'A', simplified: true });
    const all = versionExercises(s);
    expect(all.map((v) => v.exercise.id)).toEqual(['e1', 'e2', 'e3', 'e4', 'e6', 'e7']);
    expect(all.map((v) => v.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(s.maxPoints).toBe(19);
    expect(all[0]?.choice?.options).toHaveLength(3);
    expect(all[0]?.choice?.options.map((o) => o.text)).toContain('Il newton');
    expect(all[0]?.hint).toBe('Porta il nome di uno scienziato inglese.');
    expect([...(all[2]?.wordBank ?? [])].sort()).toEqual(['metri al secondo', 'spazio', 'tempo']);
  });

  describe('with «Solo le lettere»', () => {
    // The options are on a picture or on the board: A, B, C, D in the teacher's order.
    const lettersPaper = () => {
      const paper = samplePaper();
      const e1 = paper.sections[0]?.exercises[0];
      if (e1?.kind !== 'choice') throw new Error('e1 is a choice');
      e1.options = ['', '', '', ''];
      e1.correct = [2];
      e1.lettersOnly = true;
      return paper;
    };
    const versions = [
      { row: 'A', simplified: false },
      { row: 'B', simplified: false },
      { row: 'A', simplified: true },
      { row: 'B', simplified: true },
    ] as const;

    it.each(versions)(
      'keeps every letter and the key in row $row (simplified: $simplified)',
      (v) => {
        const choice = versionExercises(buildVersion(lettersPaper(), v))[0]?.choice;
        expect(choice?.options.map((o) => o.source)).toEqual([0, 1, 2, 3]);
        expect(choice?.correct).toEqual([2]);
      },
    );

    it('does not ask for the texts of the letters', () => {
      expect(problemsOf(lettersPaper())).toEqual([]);
    });

    it('gives the points for the answer on the board in row B and in the simplified one', () => {
      const paper = lettersPaper();
      for (const v of versions) {
        const p = newCorrectedPaper([], v);
        p.answers.e1 = { kind: 'choice', chosen: [2] };
        expect(scorePaper(buildVersion(paper, v), p).exercises[0]?.points).toBe(2);
      }
    });
  });
});

describe('correction', () => {
  const paper = samplePaper();
  const versionOf = (p: CorrectedPaper) => buildVersion(paper, p);

  it('counts closed answers, takes the teacher’s points for open ones', () => {
    const [p1, p2, p3] = sampleCorrections() as [CorrectedPaper, CorrectedPaper, CorrectedPaper];
    const s1 = scorePaper(versionOf(p1), p1);
    // 2 + 3 (one wrong statement) + 3 + 3 + 3 + 3 + 3.
    expect(s1).toMatchObject({ points: 20, maxPoints: 22, complete: true });
    const s2 = scorePaper(versionOf(p2), p2);
    expect(s2.exercises.map((x) => x.points)).toEqual([0, 3, 1, 1, 1.5, 1.5, 2]);
    expect(s2.points).toBe(10);
    const s3 = scorePaper(versionOf(p3), p3);
    expect(s3).toMatchObject({ maxPoints: 19, complete: false });
  });

  it('reads written answers as a teacher does', () => {
    const p = newCorrectedPaper([], { row: 'A', simplified: false });
    p.answers.e3 = { kind: 'fill', written: [' Spazio. ', 'TEMPO', 'M/S'] };
    const score = scorePaper(versionOf(p), p);
    expect(score.exercises[2]?.points).toBe(3);
  });

  it('numbers new papers after the last one', () => {
    expect(newCorrectedPaper(sampleCorrections(), { row: 'B', simplified: false })).toMatchObject({
      id: 'p4',
      number: 4,
      row: 'B',
    });
  });
});

describe('formulas', () => {
  it('reads the LaTeX teachers type', () => {
    const r = parseFormula('v = \\frac{s}{t}');
    expect(r.ok).toBe(true);
    if (r.ok) expect(formulaToText(r.node)).toBe('v=(s)/(t)');
    const p = parseFormula('x^2 + \\sqrt[3]{8} \\le \\pi');
    expect(p.ok && formulaToText(p.node)).toBe('x^2+3√(8)≤π');
  });

  it('says where a formula breaks, without throwing', () => {
    expect(parseFormula('\\frac{1}{x')).toMatchObject({ ok: false, message: 'Manca «}».' });
    expect(parseFormula('\\boh')).toMatchObject({
      ok: false,
      message: 'Comando sconosciuto: \\boh.',
    });
    expect(parseFormula('^2')).toMatchObject({ ok: false });
  });

  it('splits a text into words, bold and formulas', () => {
    expect(splitRichText('Costa \\$5: **calcola** $x^2$ e $ resto')).toEqual([
      { kind: 'text', value: 'Costa $5: ' },
      { kind: 'bold', value: 'calcola' },
      { kind: 'text', value: ' ' },
      { kind: 'formula', value: 'x^2' },
      { kind: 'text', value: ' e $ resto' },
    ]);
  });
});

describe('files', () => {
  it('reads back what it writes, and refuses what is not a paper', () => {
    const paper = samplePaper();
    expect(parsePaper(JSON.parse(JSON.stringify(paper)))).toEqual(paper);
    expect(parsePaper({ ...paper, sections: 'no' })).toBeNull();
    expect(parsePaper(null)).toBeNull();
    const broken = JSON.parse(JSON.stringify(paper));
    broken.sections[0].exercises[0].kind = 'quiz';
    expect(parsePaper(broken)).toBeNull();
  });

  it('opens a paper with a damaged layout as readable', () => {
    const raw = JSON.parse(JSON.stringify(samplePaper()));
    raw.layout = { font: 'comic', sizePt: 99 };
    expect(parsePaper(raw)?.layout).toMatchObject({ font: 'arial', sizePt: 13 });
  });

  it('reads grids and corrected papers', () => {
    expect(parseGrid(STARTING_BANDS)).toEqual(STARTING_BANDS);
    expect(parseGrid(STARTING_LINEAR)).toEqual(STARTING_LINEAR);
    expect(parseGrid({ kind: 'linear', step: 0.3 })).toBeNull();
    for (const p of sampleCorrections())
      expect(parseCorrectedPaper(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(parseCorrectedPaper({ id: 'p1', number: 1, row: 'C' })).toBeNull();
  });
});
