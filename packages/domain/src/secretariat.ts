import { normalizeTaxCode } from './tax-code';
import type {
  EnrollmentEndReason,
  FinalOutcome,
  GuardianRelationship,
  ImportKind,
} from './vocabulary';

/**
 * The secretariat: enrollments that end with a reason and keep their history, the passage to the
 * next school year from the outcomes, CSV imports checked row by row.
 */

export type EndCheck =
  | { ok: true }
  | { ok: false; reason: 'already_ended' | 'end_before_start' | 'destination_required' };

export function checkEnrollmentEnd(input: {
  startsOn: string;
  endsOn: string | null;
  newEnd: string;
  reason: EnrollmentEndReason;
  destination: string | null;
}): EndCheck {
  if (input.endsOn !== null) return { ok: false, reason: 'already_ended' };
  if (input.newEnd < input.startsOn) return { ok: false, reason: 'end_before_start' };
  if (input.reason === 'transferred' && !input.destination?.trim())
    return { ok: false, reason: 'destination_required' };
  return { ok: true };
}

/** Last day (month-day of the second calendar year of the school year) of a withdrawal without effects. */
export const WITHDRAWAL_DEADLINE = '03-15';

/**
 * What a withdrawal from attendance means for the year (C.M. 20/2011,
 * «Da verificare»): by 15 March the student is not scrutinised and is not a repeater the next year
 * (`not_repeating`); later the student stays in the final scrutinio, with the year not valid
 * (`scrutinised_year_invalid`). `deadline` is a parameter: the date is not in a law of its own.
 */
export function withdrawalEffect(
  withdrawnOn: string,
  schoolYearStartsOn: string,
  deadline: string = WITHDRAWAL_DEADLINE,
): 'not_repeating' | 'scrutinised_year_invalid' {
  const last = `${Number(schoolYearStartsOn.slice(0, 4)) + 1}-${deadline}`;
  return withdrawnOn <= last ? 'not_repeating' : 'scrutinised_year_invalid';
}

export interface RolloverClass {
  id: string;
  level: number;
  section: string;
  courseId: string | null;
  campusId: string | null;
}

export interface RolloverStudent {
  studentId: string;
  classGroupId: string;
  /** The final outcome, the September one replacing a suspended judgement; `null` = none yet. */
  outcome: FinalOutcome | 'admitted_in_september' | 'not_admitted_in_september' | null;
}

export interface RolloverPlan {
  classes: { level: number; section: string; courseId: string | null; campusId: string | null }[];
  moves: { studentId: string; level: number; section: string; repeats: boolean }[];
  graduating: string[];
  /** No final outcome yet (or a suspended judgement not completed): decide before confirming. */
  pending: string[];
}

/**
 * The next year from this one: an admitted student goes to the next level of the same section,
 * one not admitted (or whose year is not valid) repeats it; the fifth year leaves; who has no
 * outcome yet is pending. The classes to create are the ones somebody goes to.
 */
export function rolloverPlan(
  classes: readonly RolloverClass[],
  studentsIn: readonly RolloverStudent[],
): RolloverPlan {
  const plan: RolloverPlan = { classes: [], moves: [], graduating: [], pending: [] };
  const wanted = new Map<string, RolloverPlan['classes'][number]>();
  for (const s of studentsIn) {
    const cls = classes.find((c) => c.id === s.classGroupId);
    if (!cls) continue;
    const admitted = s.outcome === 'admitted' || s.outcome === 'admitted_in_september';
    const repeats =
      s.outcome === 'not_admitted' ||
      s.outcome === 'year_not_valid' ||
      s.outcome === 'not_admitted_in_september';
    if (!admitted && !repeats) {
      plan.pending.push(s.studentId);
      continue;
    }
    if (admitted && cls.level === 5) {
      plan.graduating.push(s.studentId);
      continue;
    }
    const level = admitted ? cls.level + 1 : cls.level;
    const key = `${level}|${cls.section}`;
    if (!wanted.has(key))
      wanted.set(key, {
        level,
        section: cls.section,
        courseId: cls.courseId,
        campusId: cls.campusId,
      });
    plan.moves.push({ studentId: s.studentId, level, section: cls.section, repeats });
  }
  plan.classes = [...wanted.values()].sort(
    (a, b) => a.level - b.level || a.section.localeCompare(b.section),
  );
  return plan;
}

export type RowResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RELATIONSHIPS: Record<string, GuardianRelationship> = {
  madre: 'mother',
  padre: 'father',
  tutore: 'legal_guardian',
  altro: 'other',
  mother: 'mother',
  father: 'father',
  legal_guardian: 'legal_guardian',
  other: 'other',
};

/** The columns each import expects (header names). */
export const IMPORT_COLUMNS: Record<ImportKind, readonly string[]> = {
  students: ['cognome', 'nome', 'data_nascita', 'codice_fiscale', 'classe'],
  guardians: ['codice_fiscale_studente', 'email', 'nome', 'parentela'],
  teachers: ['email', 'nome'],
};

/** A date as Italian spreadsheets write it (`14/03/2010`) or ISO; `null` if neither. */
export function readDate(value: string): string | null {
  const it = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const iso = it ? `${it[3]}-${it[2]?.padStart(2, '0')}-${it[1]?.padStart(2, '0')}` : value;
  if (!DATE.test(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

/** A class as written in a list: «4B», «4 B», «4ª B». */
export function readClass(value: string): { level: number; section: string } | null {
  const m = /^([1-5])\s*[ªa°]?\s*([A-Za-z]{1,3})$/.exec(value.trim());
  return m ? { level: Number(m[1]), section: (m[2] as string).toUpperCase() } : null;
}

export function readStudentRow(r: Record<string, string>): RowResult<{
  familyName: string;
  givenName: string;
  birthDate: string;
  taxCode: string | null;
  class: { level: number; section: string } | null;
}> {
  const errors: string[] = [];
  const familyName = r.cognome ?? '';
  const givenName = r.nome ?? '';
  if (!familyName) errors.push('cognome mancante');
  if (!givenName) errors.push('nome mancante');
  const birthDate = readDate(r.data_nascita ?? '');
  if (!birthDate) errors.push('data di nascita non valida');
  const taxCode = r.codice_fiscale ? normalizeTaxCode(r.codice_fiscale) : null;
  if (r.codice_fiscale && !taxCode) errors.push('codice fiscale non valido');
  const cls = r.classe ? readClass(r.classe) : null;
  if (r.classe && !cls) errors.push('classe non valida');
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: { familyName, givenName, birthDate: birthDate as string, taxCode, class: cls },
  };
}

export function readGuardianRow(r: Record<string, string>): RowResult<{
  studentTaxCode: string;
  email: string;
  displayName: string;
  relationship: GuardianRelationship;
}> {
  const errors: string[] = [];
  const studentTaxCode = normalizeTaxCode(r.codice_fiscale_studente ?? '');
  if (!studentTaxCode) errors.push('codice fiscale dello studente non valido');
  const email = (r.email ?? '').toLowerCase();
  if (!EMAIL.test(email)) errors.push('email non valida');
  const displayName = r.nome ?? '';
  if (!displayName) errors.push('nome mancante');
  const relationship = RELATIONSHIPS[(r.parentela ?? '').toLowerCase()];
  if (!relationship) errors.push('parentela non valida (madre, padre, tutore, altro)');
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      studentTaxCode: studentTaxCode as string,
      email,
      displayName,
      relationship: relationship as GuardianRelationship,
    },
  };
}

export function readTeacherRow(
  r: Record<string, string>,
): RowResult<{ email: string; displayName: string }> {
  const errors: string[] = [];
  const email = (r.email ?? '').toLowerCase();
  if (!EMAIL.test(email)) errors.push('email non valida');
  if (!r.nome) errors.push('nome mancante');
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { email, displayName: r.nome as string } };
}

/** Header columns missing for an import. */
export function missingColumns(kind: ImportKind, header: readonly string[]): string[] {
  return IMPORT_COLUMNS[kind].filter((c) => !header.includes(c));
}

/**
 * Where the teaching posts of a new class come from when the passage copies them: the class of
 * the same section one level below (the students and, usually, the teachers move up together),
 * otherwise the class of the same level and section (a repeated class). `null`: nothing to copy.
 */
export function teachingSource<T extends { level: number; section: string }>(
  next: { level: number; section: string },
  previous: readonly T[],
): T | null {
  return (
    previous.find((c) => c.section === next.section && c.level === next.level - 1) ??
    previous.find((c) => c.section === next.section && c.level === next.level) ??
    null
  );
}
