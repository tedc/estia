import { z } from 'zod';
import { CancellationSchema, ClockSchema, DateSchema, idOf } from './common';

/** An instant with its offset, e.g. `2026-11-05T16:00:00+01:00`. */
export const InstantSchema = z.iso.datetime({ offset: true });

/**
 * The video link of an online meeting (MEE-3): https only, with a host and no credentials in it.
 * Kept in step with `isMeetingLink` of the domain.
 */
export const MeetingLinkSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    try {
      const url = new URL(v);
      return url.protocol === 'https:' && url.hostname !== '' && !url.username && !url.password;
    } catch {
      return false;
    }
  }, 'expected an https link');

export const PublishMeetingSlotSchema = z.object({
  startsAt: InstantSchema,
  durationMinutes: z.number().int().min(5).max(240),
  capacity: z.number().int().min(1).max(50).default(1),
  location: z.string().trim().max(200).default(''),
  /** An online meeting: the link, shown only to the teacher and to the families that booked. */
  onlineUrl: MeetingLinkSchema.optional(),
});

/** «Ogni martedì 10-11 a blocchi di 10 minuti» until a date: the slots are made for each week. */
export const PublishRecurringSlotsSchema = z
  .object({
    /** ISO weekday, 1 = Monday. */
    weekday: z.number().int().min(1).max(7),
    from: ClockSchema,
    to: ClockSchema,
    blockMinutes: z.number().int().min(5).max(240),
    startsOn: DateSchema,
    until: DateSchema,
    capacity: z.number().int().min(1).max(50).default(1),
    location: z.string().trim().max(200).default(''),
    /** The same video link for every block, as for a single slot. */
    onlineUrl: MeetingLinkSchema.optional(),
  })
  .refine((v) => v.from < v.to, { message: 'from must precede to', path: ['to'] })
  .refine((v) => v.startsOn <= v.until, {
    message: 'startsOn must not follow until',
    path: ['until'],
  });

/** Colloqui generali: one afternoon, the same blocks for every teacher of the classes chosen. */
export const PublishMeetingDaySchema = z
  .object({
    date: DateSchema,
    from: ClockSchema,
    to: ClockSchema,
    blockMinutes: z.number().int().min(5).max(60),
    /** Default: every class of the school year. */
    classGroupIds: z.array(idOf('classGroup')).min(1).max(200).optional(),
    capacity: z.number().int().min(1).max(50).default(1),
    location: z.string().trim().max(200).default(''),
  })
  .refine((v) => v.from < v.to, { message: 'from must precede to', path: ['to'] });

export const RecurringSlotsResultSchema = z.object({
  ids: z.array(z.string()),
  /** Days left out: the school is closed (calendar) or they are past. */
  skippedDays: z.array(z.string()),
  /** Blocks left out because they overlap a slot already published. */
  overlapping: z.number(),
});

export const MeetingBookingSchema = z.object({
  id: z.string(),
  slotId: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  guardianId: z.string(),
  guardianName: z.string(),
  cancellation: CancellationSchema,
});

/** A slot as its teacher sees it, with who booked. */
export const TeacherMeetingSlotSchema = z.object({
  id: z.string(),
  startsAt: z.string(),
  durationMinutes: z.number(),
  capacity: z.number(),
  location: z.string(),
  /** The video link of an online meeting, or null for one in presence. */
  onlineUrl: z.string().nullable(),
  cancellation: CancellationSchema,
  bookings: z.array(MeetingBookingSchema),
});

/** A slot as a family sees it: availability, never other families' names. */
export const BookableMeetingSlotSchema = z.object({
  id: z.string(),
  teacherId: z.string(),
  teacherName: z.string(),
  subjectNames: z.array(z.string()),
  startsAt: z.string(),
  durationMinutes: z.number(),
  location: z.string(),
  /** Whether the meeting is online. */
  online: z.boolean(),
  /** The video link: only to the family that booked this slot (`myBookingId`), else null. */
  onlineUrl: z.string().nullable(),
  capacity: z.number(),
  booked: z.number(),
  /** My standing booking of this slot for this student, if any. */
  myBookingId: z.string().nullable(),
});

export const BookMeetingSchema = z.object({
  slotId: idOf('meetingSlot'),
  studentId: idOf('student'),
});

export type PublishMeetingSlot = z.infer<typeof PublishMeetingSlotSchema>;
export type MeetingBooking = z.infer<typeof MeetingBookingSchema>;
export type TeacherMeetingSlot = z.infer<typeof TeacherMeetingSlotSchema>;
export type BookableMeetingSlot = z.infer<typeof BookableMeetingSlotSchema>;
export type BookMeeting = z.infer<typeof BookMeetingSchema>;
export type PublishRecurringSlots = z.infer<typeof PublishRecurringSlotsSchema>;
export type RecurringSlotsResult = z.infer<typeof RecurringSlotsResultSchema>;
export type PublishMeetingDay = z.infer<typeof PublishMeetingDaySchema>;
