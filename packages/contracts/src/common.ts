import { z } from 'zod';

// Prefixes mirror packages/domain/src/ids.ts (contracts depends on zod only); a test in
// apps/api checks they match.
export const ID_PREFIX = {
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
  adultStudentConsent: 'acs',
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
  timetableParallelSet: 'tps',
  apiClient: 'apc',
  clientGrant: 'cgr',
  gradeProposal: 'gpr',
  consentPaperAnswer: 'cpa',
  tripCompanionCommitment: 'tcc',
  tripCompanionPaperCommitment: 'tcp',
} as const;

/** A public id of one entity, e.g. `idOf('student')` accepts `stu_…` only. */
export function idOf(entity: keyof typeof ID_PREFIX) {
  return z
    .string()
    .regex(new RegExp(`^${ID_PREFIX[entity]}_[0-9a-hjkmnp-tv-z]{20}$`), `expected a ${entity} id`);
}

/** Calendar date, `YYYY-MM-DD`. */
export const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');

/** Clock time of the school day, `HH:MM`. */
export const ClockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'expected HH:MM');

export const CancelRequestSchema = z.object({ reason: z.string().trim().min(3).max(500) });

export const CancellationSchema = z
  .object({ cancelledAt: z.string(), cancelledBy: z.string(), reason: z.string() })
  .nullable();

export const CreatedResponseSchema = z.object({ id: z.string() });

export type CancelRequest = z.infer<typeof CancelRequestSchema>;
export type CreatedResponse = z.infer<typeof CreatedResponseSchema>;
