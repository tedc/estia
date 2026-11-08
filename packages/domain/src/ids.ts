import { randomBytes } from 'node:crypto';

const ID_BODY_LENGTH = 20;
// Crockford base32, lowercase: no i, l, o, u, so ids survive being read aloud or retyped.
const CROCKFORD_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';

/**
 * Every public identifier carries a prefix naming its entity (Stripe-style), e.g. `stu_7k2…`.
 * Prefixes are part of the public API: add new ones, never rename existing ones.
 */
export const ID_PREFIXES = {
  school: 'sch',
  campus: 'plx',
  schoolYear: 'yr',
  period: 'prd',
  course: 'crs',
  classGroup: 'cls',
  studyGroup: 'grp',
  subject: 'sbj',
  teaching: 'tch',
  user: 'usr',
  membership: 'mbr',
  student: 'stu',
  enrollment: 'enr',
  guardianship: 'gdn',
  lesson: 'lsn',
  grade: 'grd',
  absence: 'abs',
  justification: 'jst',
  note: 'nte',
  audit: 'aud',
  assessment: 'asm',
  communication: 'com',
  meetingSlot: 'mts',
  meetingBooking: 'mtb',
  meetingDay: 'mtd',
  timetableEntry: 'tte',
  scrutiny: 'scr',
  studentPlan: 'pln',
  substitution: 'sub',
  substitutionPaperSignature: 'sbp',
  substitutionSheet: 'sbs',
  homeworkAssignment: 'hwk',
  lessonTopicRevision: 'ltr',
  slotTime: 'slt',
  outOfClass: 'ooc',
  religionChoice: 'rlc',
  exemption: 'exm',
  standingPermission: 'prm',
  classEvent: 'cev',
  disciplinaryMeasure: 'dsc',
  pctoActivity: 'pct',
  healthNote: 'hln',
  calendarClosure: 'cld',
  calendarExtraDay: 'cxd',
  scrutinyDebt: 'dbt',
  recoveryResult: 'rcv',
  citizenshipEssay: 'ces',
  deferredOutcome: 'dfo',
  scrutinyMinutes: 'vrb',
  supportCourse: 'spc',
  supportEnrollment: 'spe',
  supportSession: 'sps',
  pickupDelegation: 'dlg',
  consentForm: 'cnf',
  consentRequest: 'cnr',
  consentResponse: 'cns',
  consentGuardianAnswer: 'cga',
  fieldTrip: 'trp',
  tripParticipant: 'tpp',
  tripCompanion: 'tpc',
  staffAbsence: 'sab',
  staffAvailability: 'avl',
  availabilityType: 'avt',
  noteCategory: 'nct',
  hourBankEntry: 'hbk',
  conversation: 'cnv',
  message: 'msg',
  messageReport: 'mrp',
  notification: 'ntf',
  attachment: 'att',
  schoolDocument: 'doc',
  documentVersion: 'dov',
  collegialBody: 'bod',
  bodyMember: 'bmb',
  bodyMeeting: 'bmt',
  agendaItem: 'agi',
  meetingAttendance: 'mat',
  meetingMinutes: 'mmn',
  meetingMinutesSignature: 'mns',
  meetingMinutesPaperSignature: 'mnp',
  scrutinyMinutesSignature: 'smg',
  scrutinyMinutesPaperSignature: 'smp',
  scrutinyBoardSignature: 'tbs',
  scrutinyBoardPaperSignature: 'tbp',
  election: 'elc',
  electionCandidate: 'ecd',
  resource: 'res',
  resourceBooking: 'rbk',
  textbookAdoption: 'tba',
  competenceModel: 'cpm',
  competenceCertificate: 'ccr',
  communicationAdhesion: 'cad',
  pfiTutor: 'ptr',
  planApproval: 'pap',
  planSignature: 'psg',
  deliberation: 'dlb',
  deliberationLink: 'dll',
  protocolEntry: 'prt',
  protocolClass: 'tit',
  publicNotice: 'alb',
  transparencySection: 'ats',
  transparencyItem: 'atc',
  staffRequest: 'srq',
  staffContract: 'sct',
  principalDelegation: 'pdl',
  paymentNotice: 'pay',
  planNeed: 'pnd',
  protocolFile: 'pfl',
  protocolFileEntry: 'pfe',
  tripCompanionHours: 'tcm',
  disciplinaryAppeal: 'dap',
  extracurricularActivity: 'xca',
  staffAssignment: 'sas',
  compensationFund: 'cfd',
  compensationVariation: 'cvr',
  compensationLine: 'cln',
  staffAppointment: 'apn',
  appointmentReport: 'apr',
  staffDegree: 'sdg',
  timetableSettings: 'tts',
  teachingLoad: 'tld',
  teacherTimetableTerms: 'ttt',
  timetableDraft: 'ttd',
  adultStudentConsent: 'acs',
  timetableParallelSet: 'tps',
  authSession: 'ses',
  authAccount: 'acc',
  authVerification: 'vrf',
  apiClient: 'apc',
  clientGrant: 'cgr',
  gradeProposal: 'gpr',
} as const;

export type IdEntity = keyof typeof ID_PREFIXES;
export type IdPrefix = (typeof ID_PREFIXES)[IdEntity];
export type Id<E extends IdEntity> = `${(typeof ID_PREFIXES)[E]}_${string}`;

export function newId<E extends IdEntity>(entity: E): Id<E> {
  const bytes = randomBytes(ID_BODY_LENGTH);
  let body = '';
  for (const byte of bytes) {
    body += CROCKFORD_ALPHABET[byte % CROCKFORD_ALPHABET.length];
  }
  return `${ID_PREFIXES[entity]}_${body}`;
}

export function isId<E extends IdEntity>(entity: E, value: string): value is Id<E> {
  const prefix = `${ID_PREFIXES[entity]}_`;
  if (!value.startsWith(prefix)) return false;
  const body = value.slice(prefix.length);
  return body.length === ID_BODY_LENGTH && [...body].every((c) => CROCKFORD_ALPHABET.includes(c));
}
