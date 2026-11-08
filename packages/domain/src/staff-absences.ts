import { addDays } from './calendar';
import { addMonths } from './cover';
import { schoolYearBounds } from './staff-requests';
import type { EmploymentKind, StaffRequestKind } from './vocabulary';

/**
 * Counts of the absences of the personnel by kind of contract (PERS-12), and the decree the
 * office issues for an absence granted or recorded. Every number is a parameter of the school
 * (`StaffAbsenceRules`), with the reading of the CCNL as the default. «Da verificare» with a DSGA:
 * comporto and pay for permanent and fixed-term staff, which absences reduce ferie and seniority.
 *
 * Days are calendar days, Sundays and holidays inside the period included: the CCNL counts the
 * comporto and the leaves that way (a Friday-to-Monday illness is four days).
 */

/** Groups of contracts with the same rules for illness. */
export const STAFF_EMPLOYMENT_GROUPS = ['permanent', 'fixed_term', 'short_term'] as const;
export type StaffEmploymentGroup = (typeof STAFF_EMPLOYMENT_GROUPS)[number];

/**
 * The group of a contract: the yearly and «fino al termine» substitutions together, the short
 * ones apart; an unknown or missing kind reads as permanent (the most protected, never less).
 */
export function employmentGroupOf(kind: EmploymentKind | null | undefined): StaffEmploymentGroup {
  if (kind === 'fixed_term_august' || kind === 'fixed_term_june') return 'fixed_term';
  if (kind === 'short_term') return 'short_term';
  return 'permanent';
}

/** A slice of the comporto paid at a share of the salary. */
export interface IllnessPayBand {
  days: number;
  /** Percent of the salary: 100, 90, 50… */
  percent: number;
}

/**
 * The illness of one group of contracts: the post kept for `protectedDays` in the window of
 * `windowMonths` before each day (the triennio), paid band after band; past the bands, unpaid.
 */
export interface IllnessRule {
  windowMonths: number;
  protectedDays: number;
  payBands: readonly IllnessPayBand[];
}

export interface StaffAbsenceRules {
  illness: Readonly<Record<StaffEmploymentGroup, IllnessRule>>;
  /**
   * Days at the start of each illness event with the deduction of the accessory pay (D.L.
   * 112/2008, art. 71, c. 1: the first ten). Zero for none.
   */
  illnessFirstDaysWithheld: number;
  /** Kinds whose days are not paid (a strike, L. 146/1990): the whole day is withheld. */
  withheldKinds: readonly StaffRequestKind[];
  /** Kinds whose days reduce the ferie of the school year in proportion. */
  holidayReducingKinds: readonly StaffRequestKind[];
  /** Kinds whose days do not count for seniority. */
  seniorityReducingKinds: readonly StaffRequestKind[];
  /** Whether the unpaid days of illness (past the paid bands) reduce ferie and seniority too. */
  unpaidIllnessReduces: boolean;
  /** Whether the decree is issued with the approval, or later by the office. */
  decreeOnApproval: boolean;
  /** The «VISTO…» lines of the school opening every decree, before the rule of the kind. */
  decreePreamble: readonly string[];
}

/**
 * The register's reading of the CCNL scuola 2006-09, «Da verificare»:
 * - permanent staff (art. 17): the post kept 18 months in the triennio, the first 9 at full pay,
 *   3 at 90%, 6 at 50% (months of 30 days);
 * - yearly and «fino al termine» substitutes (art. 19, c. 3): 9 months in the triennio, the first
 *   at full pay, the second and the third at 50%, the rest unpaid;
 * - short substitutes (art. 19, c. 10): 30 days a year at 50%.
 * No kind reduces ferie or seniority unless the school says so; a strike is withheld.
 */
export const DEFAULT_STAFF_ABSENCE_RULES: StaffAbsenceRules = {
  illness: {
    permanent: {
      windowMonths: 36,
      protectedDays: 540,
      payBands: [
        { days: 270, percent: 100 },
        { days: 90, percent: 90 },
        { days: 180, percent: 50 },
      ],
    },
    fixed_term: {
      windowMonths: 36,
      protectedDays: 270,
      payBands: [
        { days: 30, percent: 100 },
        { days: 60, percent: 50 },
      ],
    },
    short_term: {
      windowMonths: 12,
      protectedDays: 30,
      payBands: [{ days: 30, percent: 50 }],
    },
  },
  illnessFirstDaysWithheld: 10,
  withheldKinds: ['strike'],
  holidayReducingKinds: [],
  seniorityReducingKinds: [],
  unpaidIllnessReduces: true,
  decreeOnApproval: false,
  decreePreamble: [
    'VISTO il D.Lgs. 30 marzo 2001, n. 165, art. 25',
    'VISTO il CCNL del comparto Istruzione e ricerca in vigore',
  ],
};

export type StaffAbsenceRulesRefusal = 'illness_in_kinds' | 'bands_beyond_protection';

/**
 * An illness has its own rule: it is not one of the kinds withheld or reducing. The paid bands
 * cannot last longer than the post is kept.
 */
export function checkStaffAbsenceRules(
  rules: Pick<
    StaffAbsenceRules,
    'illness' | 'withheldKinds' | 'holidayReducingKinds' | 'seniorityReducingKinds'
  >,
): { ok: true } | { ok: false; reason: StaffAbsenceRulesRefusal } {
  const lists = [rules.withheldKinds, rules.holidayReducingKinds, rules.seniorityReducingKinds];
  if (lists.some((l) => l.includes('illness'))) return { ok: false, reason: 'illness_in_kinds' };
  for (const group of STAFF_EMPLOYMENT_GROUPS) {
    const rule = rules.illness[group];
    const paid = rule.payBands.reduce((sum, b) => sum + b.days, 0);
    if (paid > rule.protectedDays) return { ok: false, reason: 'bands_beyond_protection' };
  }
  return { ok: true };
}

/** An absence that happened (approved or recorded), for the counts. */
export interface PastAbsence {
  kind: StaffRequestKind;
  startsOn: string;
  endsOn: string;
}

/** The window of `months` ending on `day` (the triennio «precedente»): from the day after. */
export function illnessWindow(day: string, months: number): { from: string; to: string } {
  return { from: addDays(addMonths(day, -months), 1), to: day };
}

/** The calendar days of these absences, each day once, in order. */
function daysOf(absences: readonly PastAbsence[]): string[] {
  const days = new Set<string>();
  for (const a of absences) for (let d = a.startsOn; d <= a.endsOn; d = addDays(d, 1)) days.add(d);
  return [...days].sort();
}

const inRange = (d: string, from: string, to: string) => d >= from && d <= to;

/**
 * The share of the salary paid on each day of illness: the days of illness in the window ending
 * that day, itself included, fall in a band; past the bands, or past the comporto, nothing.
 */
function illnessPayByDay(illnessDays: readonly string[], rule: IllnessRule): Map<string, number> {
  const pay = new Map<string, number>();
  let start = 0;
  for (let i = 0; i < illnessDays.length; i += 1) {
    const day = illnessDays[i] as string;
    const { from } = illnessWindow(day, rule.windowMonths);
    while ((illnessDays[start] as string) < from) start += 1;
    pay.set(day, percentOfNth(i - start + 1, rule));
  }
  return pay;
}

/** The pay of the `n`-th day of illness in the window. */
function percentOfNth(n: number, rule: IllnessRule): number {
  if (n > rule.protectedDays) return 0;
  let reached = 0;
  for (const band of rule.payBands) {
    reached += band.days;
    if (n <= reached) return band.percent;
  }
  return 0;
}

/** The days of each illness event (consecutive days) withheld at its start. */
function firstDaysOfEvents(illnessDays: readonly string[], firstDays: number): Set<string> {
  const out = new Set<string>();
  let run = 0;
  for (let i = 0; i < illnessDays.length; i += 1) {
    const day = illnessDays[i] as string;
    run = i > 0 && addDays(illnessDays[i - 1] as string, 1) === day ? run + 1 : 1;
    if (run <= firstDays) out.add(day);
  }
  return out;
}

/** Days per share of the salary, highest share first. */
function byPercent(pays: Iterable<number>): { percent: number; days: number }[] {
  const counts = new Map<number, number>();
  for (const p of pays) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([percent, days]) => ({ percent, days }));
}

export interface StaffAbsenceCounts {
  employmentGroup: StaffEmploymentGroup;
  /** The comporto on `on`: the illness days in the window ending that day. */
  illness: {
    window: { from: string; to: string };
    days: number;
    protectedDays: number;
    remainingDays: number;
    /** The pay of a day of illness on `on` (that day, or one more), in percent. */
    nextDayPercent: number;
  };
  schoolYear: { from: string; to: string };
  /** The illness days of the school year by share of the salary. */
  illnessDaysByPay: { percent: number; days: number }[];
  /** Days of the school year with the deduction of the first days of an illness event. */
  firstDaysWithheld: number;
  /** Days of the school year not paid: a withheld kind, or illness past the paid bands. */
  unpaidDays: number;
  /** Ferie lost in the school year, in proportion to the days that reduce them. */
  holidayReductionDays: number;
  /** Days of the school year that do not count for seniority. */
  seniorityReductionDays: number;
}

/**
 * The counts of one person on `on`: the comporto in the window, the days of the school year with
 * a deduction, the ferie and the seniority lost. `holidayDaysPerYear` is the person's own ferie
 * (after seniority and part time), for the proportional reduction.
 */
export function staffAbsenceCounts(
  rules: StaffAbsenceRules,
  employmentKind: EmploymentKind | null | undefined,
  absences: readonly PastAbsence[],
  on: string,
  holidayDaysPerYear: number,
): StaffAbsenceCounts {
  const group = employmentGroupOf(employmentKind);
  const rule = rules.illness[group];
  const illnessDays = daysOf(absences.filter((a) => a.kind === 'illness'));
  const pay = illnessPayByDay(illnessDays, rule);
  const window = illnessWindow(on, rule.windowMonths);
  const inWindow = illnessDays.filter((d) => inRange(d, window.from, window.to)).length;
  const year = schoolYearBounds(on);
  const yearIllness = illnessDays.filter((d) => inRange(d, year.from, year.to));
  const first = firstDaysOfEvents(illnessDays, rules.illnessFirstDaysWithheld);
  const unpaidIllness = yearIllness.filter((d) => pay.get(d) === 0);
  const yearDaysOf = (kinds: readonly StaffRequestKind[]) =>
    daysOf(absences.filter((a) => a.kind !== 'illness' && kinds.includes(a.kind))).filter((d) =>
      inRange(d, year.from, year.to),
    );
  const withExtra = (days: string[]) =>
    new Set([...days, ...(rules.unpaidIllnessReduces ? unpaidIllness : [])]).size;
  const yearLength = daysBetween(year.from, year.to);
  const holidayReducing = withExtra(yearDaysOf(rules.holidayReducingKinds));
  return {
    employmentGroup: group,
    illness: {
      window,
      days: inWindow,
      protectedDays: rule.protectedDays,
      remainingDays: Math.max(0, rule.protectedDays - inWindow),
      nextDayPercent: percentOfNth(inWindow + (illnessDays.includes(on) ? 0 : 1), rule),
    },
    schoolYear: year,
    illnessDaysByPay: byPercent(yearIllness.map((d) => pay.get(d) ?? 0)),
    firstDaysWithheld: yearIllness.filter((d) => first.has(d)).length,
    unpaidDays: new Set([...yearDaysOf(rules.withheldKinds), ...unpaidIllness]).size,
    holidayReductionDays: Math.min(
      holidayDaysPerYear,
      Math.round((holidayDaysPerYear * holidayReducing) / yearLength),
    ),
    seniorityReductionDays: withExtra(yearDaysOf(rules.seniorityReducingKinds)),
  };
}

/** Days from `from` to `to`, both included. */
function daysBetween(from: string, to: string): number {
  return (
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
  );
}

/** What one absence costs, for its decree: its days by pay and what it takes away. */
export interface StaffAbsenceEffects {
  days: number;
  /** Illness: the days by share of the salary, and the comporto after it. */
  pay: { percent: number; days: number }[];
  firstDaysWithheld: number;
  illnessDaysInWindow: number | null;
  protectedDays: number | null;
  /** A withheld kind: the whole day is not paid. */
  withheld: boolean;
  reducesHolidays: boolean;
  reducesSeniority: boolean;
}

/**
 * The effects of `absence` given the person's other absences (`history`, which may include it):
 * for an illness the pay of each of its days and the comporto on its last day.
 */
export function staffAbsenceEffects(
  rules: StaffAbsenceRules,
  employmentKind: EmploymentKind | null | undefined,
  history: readonly PastAbsence[],
  absence: PastAbsence,
): StaffAbsenceEffects {
  const own = daysOf([absence]);
  if (absence.kind !== 'illness')
    return {
      days: own.length,
      pay: [],
      firstDaysWithheld: 0,
      illnessDaysInWindow: null,
      protectedDays: null,
      withheld: rules.withheldKinds.includes(absence.kind),
      reducesHolidays: rules.holidayReducingKinds.includes(absence.kind),
      reducesSeniority: rules.seniorityReducingKinds.includes(absence.kind),
    };
  const rule = rules.illness[employmentGroupOf(employmentKind)];
  const illnessDays = daysOf([...history.filter((a) => a.kind === 'illness'), absence]);
  const pay = illnessPayByDay(illnessDays, rule);
  const first = firstDaysOfEvents(illnessDays, rules.illnessFirstDaysWithheld);
  const window = illnessWindow(absence.endsOn, rule.windowMonths);
  const unpaid = own.some((d) => pay.get(d) === 0);
  return {
    days: own.length,
    pay: byPercent(own.map((d) => pay.get(d) ?? 0)),
    firstDaysWithheld: own.filter((d) => first.has(d)).length,
    illnessDaysInWindow: illnessDays.filter((d) => inRange(d, window.from, window.to)).length,
    protectedDays: rule.protectedDays,
    withheld: false,
    reducesHolidays: unpaid && rules.unpaidIllnessReduces,
    reducesSeniority: unpaid && rules.unpaidIllnessReduces,
  };
}

/** The words of each kind in a decree («assente per …»). */
export const STAFF_DECREE_KIND_WORDS: Readonly<Record<StaffRequestKind, string>> = {
  holiday: 'ferie',
  paid_permit: 'permesso retribuito',
  personal_permit: 'permesso per motivi personali o familiari',
  short_permit: 'permesso breve',
  law_104_permit: 'permesso della L. 104/1992',
  union_permit: 'permesso sindacale',
  leave: 'congedo',
  illness: 'malattia',
  strike: 'sciopero',
  // A request of a certificate (PERS-11) is never an absence: no decree is issued for it.
  certificate: 'richiesta di certificato',
};

/**
 * The rule each kind rests on, after the school's preamble. «Da verificare» with the CCNL in
 * force: the articles are those of the CCNL scuola 2006-09, kept by the later ones.
 */
export const STAFF_DECREE_KIND_RULES: Readonly<Record<StaffRequestKind, string>> = {
  holiday: 'VISTO l’art. 13 del CCNL scuola 2006-09 (ferie)',
  paid_permit: 'VISTO l’art. 15, c. 1, del CCNL scuola 2006-09 (permessi retribuiti)',
  personal_permit: 'VISTO l’art. 15, c. 2, del CCNL scuola 2006-09 (motivi personali o familiari)',
  short_permit: 'VISTO l’art. 16 del CCNL scuola 2006-09 (permessi brevi)',
  law_104_permit: 'VISTO l’art. 33 della L. 5 febbraio 1992, n. 104',
  union_permit: 'VISTO il CCNQ sulle prerogative sindacali in vigore',
  leave: 'VISTI l’art. 18 del CCNL scuola 2006-09 e il D.Lgs. 26 marzo 2001, n. 151',
  illness:
    'VISTI gli artt. 17 e 19 del CCNL scuola 2006-09 e l’art. 71 del D.L. 25 giugno 2008, n. 112',
  strike: 'VISTA la L. 12 giugno 1990, n. 146',
  // Never used: a request of a certificate (PERS-11) has no decree.
  certificate: 'VISTO il D.P.R. 28 dicembre 2000, n. 445',
};

export interface StaffDecreeInput {
  schoolName: string;
  applicantName: string;
  kind: StaffRequestKind;
  startsOn: string;
  endsOn: string;
  fromSlot: number | null;
  toSlot: number | null;
  minutes: number | null;
  /** The incoming protocol number of the request and its day. */
  requestSignature: string;
  requestDate: string;
  /** The outgoing protocol number of the approval; null for an illness or a strike. */
  approvalSignature: string | null;
  preamble: readonly string[];
  effects: StaffAbsenceEffects;
  /** The day of the decree. */
  date: string;
}

export interface StaffDecreeText {
  title: string;
  /** Paragraphs in order; an empty string is a blank line. */
  paragraphs: string[];
}

const italian = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The decree of an absence, as text: who, which absence, on which rules, and what it costs
 * (pay of the illness days, deductions, ferie and seniority). Rendered as a PDF by the API.
 */
export function staffDecreeText(input: StaffDecreeInput): StaffDecreeText {
  const { effects } = input;
  const period =
    input.startsOn === input.endsOn
      ? `il giorno ${italian(input.startsOn)}`
      : `dal ${italian(input.startsOn)} al ${italian(input.endsOn)}`;
  const hours =
    input.fromSlot !== null && input.toSlot !== null
      ? input.fromSlot === input.toSlot
        ? `, ${input.fromSlot}ª ora`
        : `, dalla ${input.fromSlot}ª alla ${input.toSlot}ª ora`
      : '';
  const minutes = input.minutes !== null ? `, ${input.minutes} minuti da recuperare` : '';
  const communicated = input.kind === 'illness' || input.kind === 'strike';
  const paragraphs = [
    'IL DIRIGENTE SCOLASTICO',
    '',
    `${communicated ? 'VISTA la comunicazione' : 'VISTA la domanda'} di ${input.applicantName}, prot. n. ${input.requestSignature} del ${italian(input.requestDate)};`,
    ...input.preamble.map((line) => `${line.replace(/[;.]\s*$/, '')};`),
    `${STAFF_DECREE_KIND_RULES[input.kind]};`,
    ...(input.approvalSignature
      ? [`VISTO l’accoglimento della domanda, prot. n. ${input.approvalSignature};`]
      : []),
    '',
    'DECRETA',
    '',
    `${input.applicantName} è assente per ${STAFF_DECREE_KIND_WORDS[input.kind]} ${period}${hours}${minutes} (${plural(effects.days, 'giorno', 'giorni')} di calendario).`,
  ];
  if (input.kind === 'illness') {
    const pay = effects.pay
      .map((p) =>
        p.percent === 0
          ? `${plural(p.days, 'giorno', 'giorni')} senza retribuzione`
          : `${plural(p.days, 'giorno', 'giorni')} al ${p.percent}%`,
      )
      .join(', ');
    paragraphs.push(`Retribuzione: ${pay}.`);
    if (effects.illnessDaysInWindow !== null && effects.protectedDays !== null)
      paragraphs.push(
        `Giorni di malattia nel periodo di comporto, compresa questa assenza: ${effects.illnessDaysInWindow} su ${effects.protectedDays}.`,
      );
    if (effects.firstDaysWithheld > 0)
      paragraphs.push(
        `Sui primi ${plural(effects.firstDaysWithheld, 'giorno', 'giorni')} dell’evento si applica la trattenuta dell’art. 71, c. 1, del D.L. 112/2008.`,
      );
  }
  if (effects.withheld)
    paragraphs.push(
      `Per ${effects.days === 1 ? 'il giorno' : `i ${effects.days} giorni`} si trattiene l’intera retribuzione giornaliera.`,
    );
  if (effects.reducesHolidays)
    paragraphs.push('L’assenza riduce in proporzione le ferie dell’anno scolastico.');
  if (effects.reducesSeniority)
    paragraphs.push('L’assenza non è utile ai fini dell’anzianità di servizio.');
  paragraphs.push(
    '',
    'Il presente decreto è notificato all’interessato e conservato nel fascicolo personale.',
    '',
    `${input.schoolName}, ${italian(input.date)}`,
    '',
    'IL DIRIGENTE SCOLASTICO',
  );
  return { title: 'Decreto di assenza', paragraphs };
}

/** The subject of the outgoing protocol entry of a decree: the kind stays out of it. */
export function staffDecreeSubject(requestSignature: string): string {
  return `Decreto di assenza relativo alla prot. n. ${requestSignature}`;
}
