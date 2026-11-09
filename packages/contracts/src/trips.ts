import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { CONSENT_ANSWERS } from './consents';
import { ActChannelSchema, ActProgressSchema, PaperRecordSchema } from './paper-or-register';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const FIELD_TRIP_KINDS = ['outing', 'study_trip'] as const;

/** A companion's signed sheet of the duty of supervision, recorded by the office (HYB-2). */
export const TripPaperCommitmentSchema = PaperRecordSchema.extend({ signedOn: z.string() });

const SlotSchema = z.number().int().min(1).max(12);

export const CreateFieldTripSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  kind: z.enum(FIELD_TRIP_KINDS),
  title: z.string().trim().min(3).max(200),
  destination: z.string().trim().min(2).max(300),
  startsOn: DateSchema,
  endsOn: DateSchema,
  /** Within one day only: the hours it takes; omitted = the whole day. */
  fromSlot: SlotSchema.optional(),
  toSlot: SlotSchema.optional(),
  /** The classes that go: their students become participants. */
  classGroupIds: z.array(idOf('classGroup')).min(1).max(20),
});

export const AddTripParticipantSchema = z.object({ studentId: idOf('student') });
export const AddTripCompanionSchema = z.object({ teacherId: idOf('user') });

export const AskTripAuthorisationSchema = z.object({
  body: z.string().trim().min(10).max(20000),
  deadline: DateSchema,
});

export const FieldTripSummarySchema = z.object({
  id: z.string(),
  kind: z.enum(FIELD_TRIP_KINDS),
  title: z.string(),
  destination: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  fromSlot: z.number().nullable(),
  toSlot: z.number().nullable(),
  classGroupIds: z.array(z.string()),
  approvedAt: z.string().nullable(),
  cancellation: CancellationSchema,
});

export const FieldTripSchema = FieldTripSummarySchema.extend({
  organiserId: z.string(),
  consentFormId: z.string().nullable(),
  participants: z.array(
    z.object({
      id: z.string(),
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      /** The family's answer to the authorisation; `null` = not asked or not answered. */
      authorisation: z.enum(CONSENT_ANSWERS).nullable(),
      /** The class of the student on the first day of the trip (for the printed list). */
      classGroupId: z.string().nullable().optional(),
    }),
  ),
  companions: z.array(
    z.object({
      id: z.string(),
      teacherId: z.string(),
      displayName: z.string(),
      /**
       * The duty of supervision taken on (HYB-2): `where` is `register` (a tap of the teacher) or
       * `paper` (the signed sheet recorded by the office), null = not yet.
       */
      commitment: ActProgressSchema.optional(),
      /** The standing record of the signed sheet; null = none. */
      paperCommitment: TripPaperCommitmentSchema.nullable().optional(),
    }),
  ),
  studentsPerCompanion: z.number(),
  /** For the participants with an accepted authorisation. */
  requiredCompanions: z.number(),
  /** Companions who took on the duty of supervision (HYB-2). */
  committedCompanions: z.number().optional(),
  /** The school's choice (HYB-2): where the companions commit, and whether the approval waits. */
  commitment: z.object({ channel: ActChannelSchema, beforeApproval: z.boolean() }).optional(),
});

/** The office records that a companion signed the sheet of the duty of supervision (HYB-2). */
export const RecordPaperCommitmentSchema = z.object({ signedOn: DateSchema });
export type RecordPaperCommitment = z.infer<typeof RecordPaperCommitmentSchema>;

export type CreateFieldTrip = z.infer<typeof CreateFieldTripSchema>;
export type AddTripParticipant = z.infer<typeof AddTripParticipantSchema>;
export type AddTripCompanion = z.infer<typeof AddTripCompanionSchema>;
export type AskTripAuthorisation = z.infer<typeof AskTripAuthorisationSchema>;
export type FieldTripSummary = z.infer<typeof FieldTripSummarySchema>;
export type FieldTrip = z.infer<typeof FieldTripSchema>;

/** Hours an accompanying teacher worked outside the timetable on a day of the trip. */
export const RecordCompanionHoursSchema = z.object({
  date: DateSchema,
  minutes: z.number().int().min(1).max(1440),
  note: z.string().trim().min(1).max(500).optional(),
});
export const CompanionHoursSchema = z.object({
  tripId: z.string(),
  companions: z.array(
    z.object({
      companionId: z.string(),
      teacherId: z.string(),
      teacherName: z.string(),
      totalMinutes: z.number(),
      entries: z.array(
        z.object({
          id: z.string(),
          date: z.string(),
          minutes: z.number(),
          note: z.string().nullable(),
          cancellation: CancellationSchema,
        }),
      ),
    }),
  ),
});
export type RecordCompanionHours = z.infer<typeof RecordCompanionHoursSchema>;
export type CompanionHours = z.infer<typeof CompanionHoursSchema>;
