import type { Client } from '@registro/client';
import type { GradeScale } from '@registro/test-paper';

/**
 * The register as «Verifica» sees it, in two ways with the same face: from outside with the
 * teacher's access (PRV-2, the `/client/…` routes, grades go as proposals the teacher confirms
 * in the register) and from inside the register with the teacher's own session (the routes of
 * the register; the teacher confirms in the tool and the grades are written as the teacher's).
 * Names stay in the page: nothing here is saved.
 */

export interface RegisterAssessment {
  id: string;
  classGroupId: string;
  subjectId: string;
  date: string;
  kind: string;
  /** «2ª B · Scienze · 20/11/2026 · scritta». */
  label: string;
}

export interface RegisterStudent {
  id: string;
  /** «Cognome Nome». */
  name: string;
}

export interface GradeToSend {
  studentId: string;
  written: string;
  points?: number;
  maxPoints?: number;
}

export interface RegisterGrading {
  scale: GradeScale;
  /** Whether the school keeps the points of a proposal. */
  keepPoints: boolean;
}

export interface RegisterGateway {
  /** `client`: proposals confirmed in the register; `session`: grades written now. */
  mode: 'client' | 'session';
  grading(): Promise<RegisterGrading>;
  assessments(from: string, to: string): Promise<RegisterAssessment[]>;
  students(assessment: RegisterAssessment): Promise<RegisterStudent[]>;
  send(assessment: RegisterAssessment, grades: GradeToSend[]): Promise<number>;
  /** Attaches the paper's file to the assessment (PRV-1); only inside the register. */
  attachPaper:
    | ((assessment: RegisterAssessment, filename: string, text: string) => Promise<void>)
    | null;
}

const KIND_LABELS: Record<string, string> = {
  written: 'scritta',
  oral: 'orale',
  practical: 'pratica',
  graphic: 'grafica',
};

function italianDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

export function assessmentLabel(a: {
  className: string;
  subjectName: string;
  date: string;
  kind: string;
  description?: string;
}): string {
  const parts = [a.className, a.subjectName, italianDate(a.date), KIND_LABELS[a.kind] ?? a.kind];
  if (a.description?.trim()) parts.push(a.description.trim().slice(0, 60));
  return parts.join(' · ');
}

type Answer<T> = { ok: true; data: T } | { ok: false; error: { message: string } };

function dataOf<T>(answer: Answer<T>): T {
  if (!answer.ok) throw new Error(answer.error.message || 'Il registro non ha risposto.');
  return answer.data;
}

/** From outside the register, with the token of PRV-2. */
export function clientGateway(client: Client): RegisterGateway {
  return {
    mode: 'client',
    async grading() {
      return dataOf(await client.get('/client/grading'));
    },
    async assessments(from, to) {
      const rows = dataOf(await client.get('/client/assessments', { query: { from, to } }));
      return rows.map((a) => ({
        id: a.id,
        classGroupId: a.classGroupId,
        subjectId: a.subjectId,
        date: a.date,
        kind: a.kind,
        label: assessmentLabel(a),
      }));
    },
    async students(assessment) {
      const rows = dataOf(
        await client.get('/client/assessments/{id}/students', { path: { id: assessment.id } }),
      );
      return rows.map((s) => ({ id: s.id, name: `${s.familyName} ${s.givenName}` }));
    },
    async send(assessment, grades) {
      const answer = dataOf(
        await client.post('/client/assessments/{id}/grade-proposals', {
          path: { id: assessment.id },
          body: { proposals: grades },
        }),
      ) as { ids?: unknown };
      return Array.isArray(answer.ids) ? answer.ids.length : grades.length;
    },
    attachPaper: null,
  };
}

interface Named {
  id: string;
  name: string;
}
const named = (rows: unknown): Named[] =>
  Array.isArray(rows)
    ? rows.flatMap((r) =>
        r && typeof r === 'object' && typeof r.id === 'string' && typeof r.name === 'string'
          ? [{ id: r.id, name: r.name }]
          : [],
      )
    : [];

/** From inside the register (TOOL-3), with the session: the register's own routes. */
export function sessionGateway(client: Client): RegisterGateway {
  return {
    mode: 'session',
    async grading() {
      const scale = dataOf(await client.get('/school/grade-scale-settings')) as {
        plusValue: number;
        minusValue: number;
      };
      // Inside the register the teacher writes the grades: no points are kept.
      return { scale: { min: 1, max: 10, ...scale }, keepPoints: false };
    },
    async assessments(from, to) {
      const [agenda, classes, subjects] = await Promise.all([
        client.get('/me/agenda', { query: { from, to } }).then(dataOf),
        client.get('/classes').then(dataOf),
        client.get('/subjects').then(dataOf),
      ]);
      const className = new Map(classes.map((c) => [c.id, c.name]));
      const subjectName = new Map(named(subjects).map((s) => [s.id, s.name]));
      return agenda.assessments
        .filter((a) => !a.cancellation)
        .map((a) => ({
          id: a.id,
          classGroupId: a.classGroupId,
          subjectId: a.subjectId,
          date: a.date,
          kind: a.kind,
          label: assessmentLabel({
            className: className.get(a.classGroupId) ?? 'Classe',
            subjectName: subjectName.get(a.subjectId) ?? 'Materia',
            date: a.date,
            kind: a.kind,
            description: a.description,
          }),
        }));
    },
    async students(assessment) {
      const rows = dataOf(
        await client.get('/classes/{id}/enrollments', {
          path: { id: assessment.classGroupId },
          query: { date: assessment.date },
        }),
      );
      if (!Array.isArray(rows)) return [];
      return rows
        .flatMap((r: { student?: { id?: unknown; givenName?: unknown; familyName?: unknown } }) =>
          r.student && typeof r.student.id === 'string'
            ? [
                {
                  id: r.student.id,
                  name: `${String(r.student.familyName)} ${String(r.student.givenName)}`,
                },
              ]
            : [],
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'it'));
    },
    async send(assessment, grades) {
      let count = 0;
      for (const g of grades) {
        dataOf(
          await client.post('/grades', {
            body: {
              studentId: g.studentId,
              subjectId: assessment.subjectId,
              date: assessment.date,
              kind:
                (['written', 'oral', 'practical', 'graphic'] as const).find(
                  (k) => k === assessment.kind,
                ) ?? 'written',
              written: g.written,
            },
          }),
        );
        count++;
      }
      return count;
    },
    async attachPaper(assessment, filename, text) {
      dataOf(
        await client.post('/attachments', {
          query: { ownerKind: 'assessment', ownerId: assessment.id, filename },
          body: new Blob([text], { type: 'application/json' }),
        }),
      );
    },
  };
}

/**
 * Inside the register each grade is an act that is never deleted: they go one at a time and
 * `onWritten` hears of each as soon as it is written, so a failure halfway leaves the teacher
 * with the ones written marked and a retry sends only the others.
 */
export async function sendOneByOne<K>(
  gateway: RegisterGateway,
  assessment: RegisterAssessment,
  items: readonly { key: K; grade: GradeToSend }[],
  onWritten: (key: K) => void,
): Promise<number> {
  let count = 0;
  for (const { key, grade } of items) {
    await gateway.send(assessment, [grade]);
    count++;
    onWritten(key);
  }
  return count;
}
