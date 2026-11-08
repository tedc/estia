import type { RowResult } from './secretariat';
import { normalizeTaxCode } from './tax-code';
import type { ConvocationState, HiringAnswer, HiringRole, StaffQualification } from './vocabulary';

/**
 * Graduatorie d'istituto and convocations of substitutes (PERS-9): the office imports the
 * rankings of the school (by classe di concorso or ATA profile, band and position), opens a post
 * and convokes the first aspirants in order; the school decides how many at a time, how long they
 * have to answer, whether who refused is offered again, whether who already works here is.
 */

/** The columns of a ranking file; `punteggio` is optional. */
export const HIRING_RANKING_COLUMNS = [
  'graduatoria',
  'fascia',
  'posizione',
  'cognome',
  'nome',
  'codice_fiscale',
  'email',
] as const;

export interface RankingRow {
  /** «A-12», «ADSS», «AA» (assistente amministrativo), «CS» (collaboratore scolastico). */
  ranking: string;
  band: number;
  position: number;
  score: number | null;
  familyName: string;
  givenName: string;
  taxCode: string;
  email: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RANKING = /^[A-Z0-9][A-Z0-9-]{0,19}$/;
const BANDS: Record<string, number> = {
  '1': 1,
  '2': 2,
  '3': 3,
  i: 1,
  ii: 2,
  iii: 3,
  prima: 1,
  seconda: 2,
  terza: 3,
};

/** A ranking code as written: «a12» and «A 12» are «A-12». */
export function normalizeRanking(value: string): string | null {
  let code = value.trim().toUpperCase().replace(/\s+/g, '-');
  const m = /^([A-Z])-?(\d{1,3})$/.exec(code);
  if (m) code = `${m[1]}-${(m[2] as string).padStart(2, '0')}`;
  return RANKING.test(code) ? code : null;
}

/** One line of a ranking file, checked. */
export function readRankingRow(r: Record<string, string>): RowResult<RankingRow> {
  const errors: string[] = [];
  const ranking = normalizeRanking(r.graduatoria ?? '');
  if (!ranking) errors.push('graduatoria non valida (per esempio A-12, ADSS, AA, CS)');
  const band = BANDS[(r.fascia ?? '').trim().toLowerCase()];
  if (!band) errors.push('fascia non valida (1, 2 o 3)');
  const position = /^\d{1,6}$/.test(r.posizione ?? '') ? Number(r.posizione) : 0;
  if (position < 1) errors.push('posizione non valida');
  let score: number | null = null;
  if (r.punteggio) {
    score = Number(r.punteggio.replace(',', '.'));
    if (!Number.isFinite(score) || score < 0 || score >= 100000)
      errors.push('punteggio non valido');
  }
  const familyName = r.cognome ?? '';
  const givenName = r.nome ?? '';
  if (!familyName) errors.push('cognome mancante');
  if (!givenName) errors.push('nome mancante');
  const taxCode = normalizeTaxCode(r.codice_fiscale ?? '');
  if (!taxCode) errors.push('codice fiscale non valido');
  const email = (r.email ?? '').toLowerCase();
  if (!EMAIL.test(email)) errors.push('email non valida');
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      ranking: ranking as string,
      band: band as number,
      position,
      score,
      familyName,
      givenName,
      taxCode: taxCode as string,
      email,
    },
  };
}

/**
 * Every line of a ranking file: the rows that are right, and the errors by line (the header is
 * line 1). Two aspirants in the same place of a ranking, or one person twice in a ranking, are
 * errors of both lines after the first.
 */
export function readRankingFile(records: readonly Record<string, string>[]): {
  rows: RankingRow[];
  errors: { line: number; messages: string[] }[];
} {
  const rows: RankingRow[] = [];
  const errors: { line: number; messages: string[] }[] = [];
  const places = new Set<string>();
  const people = new Set<string>();
  records.forEach((record, i) => {
    const line = i + 2;
    const row = readRankingRow(record);
    if (!row.ok) {
      errors.push({ line, messages: row.errors });
      return;
    }
    const messages: string[] = [];
    const place = `${row.value.ranking}|${row.value.band}|${row.value.position}`;
    const person = `${row.value.ranking}|${row.value.taxCode}`;
    if (places.has(place)) messages.push('posizione già usata in questa graduatoria e fascia');
    if (people.has(person)) messages.push('persona già presente in questa graduatoria');
    places.add(place);
    people.add(person);
    if (messages.length) errors.push({ line, messages });
    else rows.push(row.value);
  });
  return { rows, errors };
}

/** The school's way of convoking (a group of its criteria). */
export interface HiringRules {
  /** Aspirants convoked at once for a post. */
  convokeCount: number;
  /** Hours they have to answer. */
  responseHours: number;
  /** Who refused a post of a ranking this school year is not convoked again from it. */
  excludeRefusals: boolean;
  /** Who already has an accepted post of this school on overlapping days is convoked too. */
  offerToEmployed: boolean;
}

export const DEFAULT_HIRING_RULES: HiringRules = {
  convokeCount: 1,
  responseHours: 24,
  excludeRefusals: true,
  offerToEmployed: false,
};

export interface HiringCandidate {
  id: string;
  band: number;
  position: number;
  taxCode: string;
}

/**
 * The next aspirants to convoke for a post: in order of band, then of position, skipping who was
 * already convoked for it, who refused (when the school says so) and who already works here on
 * those days (unless the school offers to them too). At most `count`, the school's number unless
 * the office asks for another one.
 */
export function nextCandidates<T extends HiringCandidate>(
  entries: readonly T[],
  skip: {
    /** Tax codes of who was already convoked for this post (a re-import makes new entries). */
    convoked: ReadonlySet<string>;
    /** Tax codes of who refused a post of this ranking this year. */
    refused: ReadonlySet<string>;
    /** Tax codes of who accepted a post of this school on overlapping days. */
    employed: ReadonlySet<string>;
  },
  rules: HiringRules,
  count: number = rules.convokeCount,
): T[] {
  return [...entries]
    .sort(
      (a, b) => a.band - b.band || a.position - b.position || a.taxCode.localeCompare(b.taxCode),
    )
    .filter(
      (e) =>
        !skip.convoked.has(e.taxCode) &&
        !(rules.excludeRefusals && skip.refused.has(e.taxCode)) &&
        !(!rules.offerToEmployed && skip.employed.has(e.taxCode)),
    )
    .slice(0, Math.max(0, count));
}

/** The deadline of a convocation sent at `now`. */
export function convocationDeadline(now: Date, responseHours: number): Date {
  return new Date(now.getTime() + responseHours * 3_600_000);
}

/** Where a convocation is at `now`. */
export function convocationState(
  c: { answer: HiringAnswer | null; respondBy: Date; cancelledAt: Date | null },
  now: Date,
): ConvocationState {
  if (c.cancelledAt) return 'withdrawn';
  if (c.answer) return c.answer;
  return now.getTime() > c.respondBy.getTime() ? 'expired' : 'pending';
}

export type HiringPostRefusal = 'dates_out_of_order' | 'weekly_minutes_out_of_range';

/** A post to fill: the end does not come before the start, the hours are a weekly load. */
export function checkHiringPost(post: {
  startsOn: string;
  endsOn: string;
  weeklyMinutes: number;
}): { ok: true } | { ok: false; reason: HiringPostRefusal } {
  if (post.endsOn < post.startsOn) return { ok: false, reason: 'dates_out_of_order' };
  if (post.weeklyMinutes < 60 || post.weeklyMinutes > 3000)
    return { ok: false, reason: 'weekly_minutes_out_of_range' };
  return { ok: true };
}

export type ConvocationAnswerRefusal =
  | 'already_answered'
  | 'convocation_withdrawn'
  | 'post_closed'
  | 'post_filled'
  | 'deadline_passed';

/**
 * Whether the office may record this answer: once, on a convocation not withdrawn, of a post
 * still open. A refusal is recorded even after the deadline; an acceptance only before it, and
 * only while nobody else accepted the post.
 */
export function checkConvocationAnswer(input: {
  state: ConvocationState;
  answer: HiringAnswer;
  postCancelled: boolean;
  postFilled: boolean;
}): { ok: true } | { ok: false; reason: ConvocationAnswerRefusal } {
  if (input.state === 'withdrawn') return { ok: false, reason: 'convocation_withdrawn' };
  if (input.state === 'accepted' || input.state === 'refused')
    return { ok: false, reason: 'already_answered' };
  if (input.postCancelled) return { ok: false, reason: 'post_closed' };
  if (input.answer === 'refused') return { ok: true };
  if (input.postFilled) return { ok: false, reason: 'post_filled' };
  if (input.state === 'expired') return { ok: false, reason: 'deadline_passed' };
  return { ok: true };
}

/** What the contract of an accepted post records in the personal file. */
export function hiringContractOf(post: { role: HiringRole; ranking: string }): {
  qualification: StaffQualification;
  competitionClass: string | null;
} {
  const qualification: Record<HiringRole, StaffQualification> = {
    teacher: 'teacher',
    technical_assistant: 'technical_assistant',
    school_assistant: 'school_assistant',
    admin_assistant_students: 'admin_assistant',
    admin_assistant_staff: 'admin_assistant',
  };
  return {
    qualification: qualification[post.role],
    competitionClass: post.role === 'teacher' ? post.ranking : null,
  };
}
