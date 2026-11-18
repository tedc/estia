import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const BODY_KINDS = [
  'class_council',
  'teachers_board',
  'department',
  'school_council',
  'executive_board',
  'guarantee_body',
  'committee',
  'glo',
] as const;
/** Bodies a school may open to the whole staff: never a GLO, which handles one student's health. */
export const PUBLIC_REGISTER_ELIGIBLE_KINDS = BODY_KINDS.filter((k) => k !== 'glo');
export const BODY_MEMBER_ROLES = [
  'chair',
  'secretary',
  'teacher',
  'parent_rep',
  'student_rep',
  'staff_rep',
  'member',
] as const;
export const ELECTORAL_CATEGORIES = ['parent', 'student', 'teacher', 'staff'] as const;

export const CreateBodySchema = z.object({
  schoolYearId: idOf('schoolYear'),
  kind: z.enum(BODY_KINDS),
  name: z.string().trim().min(3).max(200),
  /** Only for a class council. */
  classGroupId: idOf('classGroup').optional(),
  /** Only for a GLO: the student whose inclusion it works on. */
  studentId: idOf('student').optional(),
});

export const AddBodyMemberSchema = z.object({
  userId: idOf('user').optional(),
  displayName: z.string().trim().min(2).max(200),
  /** What a member without an account is there as: «Specialista ASL», «Esperto esterno». */
  qualification: z.string().trim().min(2).max(200).optional(),
  role: z.enum(BODY_MEMBER_ROLES),
  startsOn: DateSchema,
  endsOn: DateSchema.optional(),
});

export const BodySchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  kind: z.enum(BODY_KINDS),
  name: z.string(),
  classGroupId: z.string().nullable(),
  studentId: z.string().nullable(),
  cancellation: CancellationSchema,
});

export const BodyMemberSchema = z.object({
  /** `null` for members by right (the class teachers, the elected representatives). */
  id: z.string().nullable(),
  userId: z.string().nullable(),
  displayName: z.string(),
  qualification: z.string().nullable(),
  role: z.enum(BODY_MEMBER_ROLES),
  byRight: z.boolean(),
});

export const BodyMeetingOnlineUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
      } catch {
        return false;
      }
    },
    { message: 'expected an HTTPS URL without credentials' },
  );

export const ConveneMeetingSchema = z.object({
  scheduledAt: z.iso.datetime({ offset: true }),
  place: z.string().trim().min(2).max(300),
  onlineUrl: BodyMeetingOnlineUrlSchema.optional(),
  agenda: z.array(z.string().trim().min(2).max(500)).min(1).max(40),
  /** Convened with less notice than the school's rule: why. */
  urgentReason: z.string().trim().min(3).max(500).optional(),
  /** Also a communication to the members with an account (default). */
  notify: z.boolean().default(true),
});

export const RecordAttendanceSchema = z.object({
  entries: z
    .array(
      z.object({
        attendanceId: idOf('meetingAttendance'),
        present: z.boolean(),
        justified: z.boolean().default(false),
        /**
         * A present member who leaves during the meeting: the item they leave before. They do not
         * count in the quorum of the deliberations from that item on (DEL-2). Left out: stayed.
         */
        leftBeforeAgendaItemId: idOf('agendaItem').nullable().optional(),
        /** A present member who arrives late: the item they arrive at. Left out: on time. */
        arrivedAtAgendaItemId: idOf('agendaItem').nullable().optional(),
      }),
    )
    .min(1)
    .max(300),
  /**
   * Recorded from the signed attendance sheet (HYB-7), where the school takes paper; without it,
   * directly in the register, where the school takes the register.
   */
  fromSheet: z.boolean().default(false),
});

export const MinutesPointSchema = z.object({
  agendaItemId: idOf('agendaItem'),
  text: z.string().trim().max(50_000),
});
/**
 * A new version of the minutes: one text (`body`), point by point of the agenda (`points`), or
 * neither for a draft from the convocation and the attendance.
 */
export const CreateMeetingMinutesSchema = z
  .object({
    body: z.string().trim().min(10).max(200_000).optional(),
    points: z.array(MinutesPointSchema).min(1).max(100).optional(),
  })
  .refine((v) => !(v.body && v.points), {
    message: 'either body or points',
    path: ['points'],
  })
  .refine((v) => !v.points || v.points.some((p) => p.text), {
    message: 'at least one point with some text',
    path: ['points'],
  })
  .refine(
    (v) => !v.points || new Set(v.points.map((p) => p.agendaItemId)).size === v.points.length,
    {
      message: 'one entry per agenda item',
      path: ['points'],
    },
  );

export const BodyMeetingSchema = z.object({
  id: z.string(),
  bodyId: z.string(),
  scheduledAt: z.string(),
  place: z.string(),
  onlineUrl: BodyMeetingOnlineUrlSchema.nullable().optional(),
  urgentReason: z.string().nullable(),
  agenda: z.array(
    z.object({
      id: z.string(),
      position: z.number(),
      title: z.string(),
      /** Who was there for this item (entries and exits counted); null before the roll call. */
      presentCount: z.number().nullable(),
    }),
  ),
  attendance: z.array(
    z.object({
      id: z.string(),
      userId: z.string().nullable(),
      displayName: z.string(),
      qualification: z.string().nullable(),
      role: z.enum(BODY_MEMBER_ROLES),
      present: z.boolean().nullable(),
      justified: z.boolean(),
      /** The item the member left before, if they left during the meeting. */
      leftBeforeAgendaItemId: z.string().nullable(),
      /** The item the member arrived at, if they arrived late. */
      arrivedAtAgendaItemId: z.string().nullable(),
    }),
  ),
  minutes: z.array(
    z.object({
      /** The id files are attached to (`ownerKind=meeting_minutes`). */
      id: z.string(),
      version: z.number(),
      body: z.string(),
      /** The text of each point, when written point by point; null for one text. */
      points: z.array(z.object({ agendaItemId: z.string(), text: z.string() })).nullable(),
      createdBy: z.string(),
      approvedAt: z.string().nullable(),
    }),
  ),
  cancellation: CancellationSchema,
});

export const RecordElectionSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  bodyKind: z.enum(BODY_KINDS),
  classGroupId: idOf('classGroup').optional(),
  category: z.enum(ELECTORAL_CATEGORIES),
  seats: z.number().int().min(1).max(30),
  heldOn: DateSchema,
  candidates: z
    .array(
      z.object({
        displayName: z.string().trim().min(2).max(200),
        studentId: idOf('student').optional(),
        userId: idOf('user').optional(),
        votes: z.number().int().min(0).max(100_000),
      }),
    )
    .min(1)
    .max(200),
  /** A tie on the last seat: the positions (in `candidates`) drawn by lot. */
  drawn: z.array(z.number().int().min(0)).max(30).default([]),
});

export const RepresentativeSchema = z.object({
  candidateId: z.string(),
  electionId: z.string(),
  bodyKind: z.enum(BODY_KINDS),
  classGroupId: z.string().nullable(),
  category: z.enum(ELECTORAL_CATEGORIES),
  displayName: z.string(),
  studentId: z.string().nullable(),
  userId: z.string().nullable(),
  votes: z.number(),
  heldOn: z.string(),
});

export type CreateBody = z.infer<typeof CreateBodySchema>;
export type AddBodyMember = z.infer<typeof AddBodyMemberSchema>;
export type Body = z.infer<typeof BodySchema>;
export type BodyMember = z.infer<typeof BodyMemberSchema>;
export type ConveneMeeting = z.infer<typeof ConveneMeetingSchema>;
export type RecordAttendance = z.infer<typeof RecordAttendanceSchema>;
export type CreateMeetingMinutes = z.infer<typeof CreateMeetingMinutesSchema>;
export type BodyMeeting = z.infer<typeof BodyMeetingSchema>;
export type RecordElection = z.infer<typeof RecordElectionSchema>;
export type Representative = z.infer<typeof RepresentativeSchema>;
