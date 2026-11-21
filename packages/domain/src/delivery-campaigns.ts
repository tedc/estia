/**
 * Delivery campaigns (DOC-4): the students' office asks for one document of a template from a
 * group of people by a deadline (the work plans of every teaching post of the first classes by
 * 31 October, the programme taught by June), and sees who handed it in, who is late, who had it
 * sent back. The documents go to the office inside the register, never by email.
 *
 * Pure: the API finds the expected documents (teaching posts, coordinators, people) and their
 * state inside the tenant; the domain checks a campaign, proposes its deadline from the template
 * and decides where each expected document stands. Nothing here is a choice of the school: the
 * deadline proposed by the template is only a starting value, changed for each campaign.
 */
import { toCsv } from './csv';
import type { TemplateDeadline } from './document-templates';
import type {
  DeliveryAudience,
  DeliveryCampaignStatus,
  DeliveryState,
  DocumentStatus,
  DocumentTemplateScope,
} from './vocabulary';

export const DELIVERY_CAMPAIGN_LIMITS = {
  title: 200,
  note: 2_000,
  classes: 500,
  people: 1_000,
} as const;

/**
 * Who a campaign of a template of each scope can ask: a teaching post is filled by its teacher,
 * a class by its coordinator, a person by themselves, a project by its referent. The other
 * scopes (trip, department, campus, school) have one document each and no campaign yet.
 */
export const AUDIENCES_OF_SCOPE: Record<DocumentTemplateScope, readonly DeliveryAudience[]> = {
  teaching: ['teaching_teachers'],
  class: ['class_coordinators'],
  person: ['people'],
  project: ['project_referents'],
  trip: [],
  department: [],
  campus: [],
  school: [],
};

/** Stable codes of what is wrong in a campaign: add codes, never rename them. */
export const DELIVERY_CAMPAIGN_PROBLEMS = [
  'title_missing',
  'title_too_long',
  'note_too_long',
  'audience_not_in_scope',
  'people_missing',
  'people_not_allowed',
  'classes_not_allowed',
  'too_many',
  'repeated',
  'deadline_invalid',
] as const;
export type DeliveryCampaignProblemCode = (typeof DELIVERY_CAMPAIGN_PROBLEMS)[number];

export interface DeliveryCampaignProblem {
  code: DeliveryCampaignProblemCode;
  /** Where: `title`, `personIds[2]`. */
  path: string;
}

export type DeliveryCampaignCheck =
  | { ok: true }
  | { ok: false; problems: DeliveryCampaignProblem[] };

export interface DeliveryCampaignInput {
  title: string;
  note?: string | null;
  audience: DeliveryAudience;
  /** The classes asked (teaching posts and coordinators); empty = every class of the template. */
  classGroupIds: readonly string[];
  /** The people asked (required for `people`; for `teaching_teachers`, only their posts). */
  personIds: readonly string[];
  deadline: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a text is a real day of the calendar, `YYYY-MM-DD`. */
export function isCalendarDate(text: string): boolean {
  if (!ISO_DATE.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

/** Whether a campaign of a template of this scope is usable: every problem, in order. */
export function checkDeliveryCampaign(
  scope: DocumentTemplateScope,
  input: DeliveryCampaignInput,
): DeliveryCampaignCheck {
  const problems: DeliveryCampaignProblem[] = [];
  const add = (code: DeliveryCampaignProblemCode, path: string) => problems.push({ code, path });
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title === '') add('title_missing', 'title');
  else if (title.length > DELIVERY_CAMPAIGN_LIMITS.title) add('title_too_long', 'title');
  if (typeof input.note === 'string' && input.note.length > DELIVERY_CAMPAIGN_LIMITS.note)
    add('note_too_long', 'note');
  if (!AUDIENCES_OF_SCOPE[scope].includes(input.audience)) add('audience_not_in_scope', 'audience');

  const classes = input.classGroupIds ?? [];
  const people = input.personIds ?? [];
  const byClass = input.audience === 'teaching_teachers' || input.audience === 'class_coordinators';
  if (!byClass && classes.length > 0) add('classes_not_allowed', 'classGroupIds');
  if (classes.length > DELIVERY_CAMPAIGN_LIMITS.classes) add('too_many', 'classGroupIds');
  if (input.audience === 'people' && people.length === 0) add('people_missing', 'personIds');
  if (input.audience === 'class_coordinators' && people.length > 0)
    add('people_not_allowed', 'personIds');
  if (people.length > DELIVERY_CAMPAIGN_LIMITS.people) add('too_many', 'personIds');
  const repeated = (list: readonly string[], path: string) => {
    const seen = new Set<string>();
    list.forEach((id, i) => {
      if (seen.has(id)) add('repeated', `${path}[${i}]`);
      seen.add(id);
    });
  };
  repeated(classes, 'classGroupIds');
  repeated(people, 'personIds');
  if (!isCalendarDate(input.deadline)) add('deadline_invalid', 'deadline');
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

/**
 * The deadline a template proposes for a campaign in a school year: its day of the year
 * (`yearly`, 31 October) in the year's calendar, the first such day from the start of the year.
 * None when the template has no deadline or counts days before an event (a trip, a meeting),
 * or the day falls outside the year: the office then writes it.
 */
export function proposedDeadline(
  deadline: TemplateDeadline,
  year: { startsOn: string; endsOn: string },
): string | null {
  if (deadline.kind !== 'yearly') return null;
  const startYear = Number(year.startsOn.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, '0');
  for (const y of [startYear, startYear + 1]) {
    const day = `${y}-${pad(deadline.month)}-${pad(deadline.day)}`;
    // 29 February of a common year: the last day of February.
    const real = isCalendarDate(day) ? day : `${y}-02-28`;
    if (real >= year.startsOn && real <= year.endsOn) return real;
  }
  return null;
}

/** Where a campaign is: closed and cancelled are final, and exclusive. */
export function deliveryCampaignStatus(campaign: {
  closedAt: unknown;
  cancelledAt: unknown;
}): DeliveryCampaignStatus {
  if (campaign.cancelledAt) return 'cancelled';
  if (campaign.closedAt) return 'closed';
  return 'open';
}

/** Stable codes of a change refused on a campaign. */
export type DeliveryCampaignRefusal = 'campaign_closed' | 'campaign_cancelled';

/** Whether a campaign still takes changes (deadline, paper deliveries, closing, cancelling). */
export function campaignOpen(
  status: DeliveryCampaignStatus,
): { ok: true } | { ok: false; reason: DeliveryCampaignRefusal } {
  if (status === 'cancelled') return { ok: false, reason: 'campaign_cancelled' };
  if (status === 'closed') return { ok: false, reason: 'campaign_closed' };
  return { ok: true };
}

/** The document expected from one person, as the API found it. */
export interface ExpectedDocument {
  status: DocumentStatus;
  /** The day it was handed in, in Italy; null when never handed in. */
  submittedOn: string | null;
  /** Sent back with a reason and not handed in again. */
  returned: boolean;
  cancelled: boolean;
}

export interface DeliveryOutcome {
  state: DeliveryState;
  /** Where it was handed in: in the register, or on paper recorded by the office. */
  channel: 'register' | 'paper' | null;
  deliveredOn: string | null;
}

/**
 * Where one expected document stands on a day: handed in (in the register or on paper recorded
 * by the office) by the deadline or late; sent back to be changed; or still missing, in time or
 * overdue. A cancelled document is as if never written. The register comes before paper.
 */
export function deliveryState(input: {
  deadline: string;
  today: string;
  document: ExpectedDocument | null;
  paperOn: string | null;
}): DeliveryOutcome {
  const { deadline, today, document, paperOn } = input;
  const live = document && !document.cancelled ? document : null;
  const delivered = (on: string, channel: 'register' | 'paper'): DeliveryOutcome => ({
    state: on <= deadline ? 'delivered' : 'delivered_late',
    channel,
    deliveredOn: on,
  });
  if (live && live.status !== 'draft' && live.submittedOn)
    return delivered(live.submittedOn, 'register');
  if (paperOn) return delivered(paperOn, 'paper');
  if (live?.returned) return { state: 'returned', channel: null, deliveredOn: null };
  return { state: today > deadline ? 'overdue' : 'pending', channel: null, deliveredOn: null };
}

export type DeliveryCounts = Record<DeliveryState, number> & { total: number };

/** How many expected documents are in each state. */
export function deliveryCounts(states: readonly DeliveryState[]): DeliveryCounts {
  const counts: DeliveryCounts = {
    pending: 0,
    overdue: 0,
    returned: 0,
    delivered: 0,
    delivered_late: 0,
    total: states.length,
  };
  for (const state of states) counts[state] += 1;
  return counts;
}

/** Whether an expected document is still awaited by the office: missing or sent back. */
export const awaited = (state: DeliveryState): boolean =>
  state === 'pending' || state === 'overdue' || state === 'returned';

export const DELIVERY_STATE_LABELS: Record<DeliveryState, string> = {
  pending: 'Da consegnare',
  overdue: 'In ritardo',
  returned: 'Restituito',
  delivered: 'Consegnato',
  delivered_late: 'Consegnato in ritardo',
};

/** One row of the dashboard, as the CSV export writes it. */
export interface DeliveryCsvRow {
  className: string | null;
  campusName: string | null;
  schoolOrder: string | null;
  subjectName: string | null;
  personName: string | null;
  state: DeliveryState;
  channel: 'register' | 'paper' | null;
  deliveredOn: string | null;
}

const italian = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';

/** The dashboard of a campaign as CSV for Italian spreadsheets, one row per expected document. */
export function deliveriesCsv(rows: readonly DeliveryCsvRow[]): string {
  return toCsv([
    ['Classe', 'Plesso', 'Ordine', 'Materia', 'Chi consegna', 'Stato', 'Consegnato il', 'Dove'],
    ...rows.map((r) => [
      r.className,
      r.campusName,
      r.schoolOrder,
      r.subjectName,
      r.personName,
      DELIVERY_STATE_LABELS[r.state],
      italian(r.deliveredOn),
      r.channel === 'paper' ? 'su carta' : r.channel === 'register' ? 'nel registro' : '',
    ]),
  ]);
}
