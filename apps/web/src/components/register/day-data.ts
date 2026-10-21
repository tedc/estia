import {
  AgendaSchema,
  AttendanceEventSchema,
  ClassEventSchema,
  ClassTimetableSchema,
  EnrollmentSchema,
  GradeSchema,
  LessonSchema,
  MandatoryHoursSchema,
  NoteSchema,
  OutOfClassSchema,
  RollCallSchema,
  SlotTimeSchema,
  SubstitutionSchema,
} from '@registro/contracts';
import { z } from 'zod';
import type { Session } from '@/components/session';
import { addDays } from '@/lib/format';
import { bellSchedule } from '@/lib/slots';

export const HEAT_FROM_DAYS = 42;

/** Everything the class register shows for one day, loaded in one go. */
export async function loadDay(call: Session['call'], classId: string, date: string, slot: number) {
  const c = `/classes/${classId}`;
  const range = `from=${date}&to=${date}`;
  const [
    lessons,
    enrollments,
    attendance,
    notes,
    events,
    substitutions,
    timetable,
    slotTimes,
    outOfClass,
    agenda,
    hours,
    rollCall,
    grades,
  ] = await Promise.all([
    call(`${c}/lessons?${range}`, { schema: z.array(LessonSchema) }),
    call(`${c}/enrollments?date=${date}`, { schema: z.array(EnrollmentSchema) }),
    call(`${c}/attendance?from=${addDays(date, -HEAT_FROM_DAYS)}&to=${date}`, {
      schema: z.array(AttendanceEventSchema),
    }),
    call(`${c}/notes`, { schema: z.array(NoteSchema) }),
    call(`${c}/class-events?${range}`, { schema: z.array(ClassEventSchema) }),
    call(`${c}/substitutions?${range}`, { schema: z.array(SubstitutionSchema) }),
    call(`${c}/timetable?on=${date}`, { schema: ClassTimetableSchema }),
    call(`/slot-times?on=${date}`, { schema: z.array(SlotTimeSchema) }),
    call(`${c}/out-of-class?${range}`, { schema: z.array(OutOfClassSchema) }),
    call(`${c}/agenda?from=${date}&to=${addDays(date, 7)}`, { schema: AgendaSchema }),
    call(`${c}/mandatory-hours`, { schema: MandatoryHoursSchema }).catch(() => null),
    call(`${c}/roll-call?slot=${slot}&date=${date}`, { schema: RollCallSchema }),
    call(`${c}/grades`, { schema: z.array(GradeSchema) }).catch(() => []),
  ]);
  return {
    lessons,
    enrollments,
    attendance,
    notes,
    events,
    substitutions,
    timetable,
    bells: bellSchedule(slotTimes),
    hasBells: slotTimes.length > 0,
    outOfClass,
    agenda,
    hours,
    rollCall,
    grades,
  };
}

export type DayData = Awaited<ReturnType<typeof loadDay>>;
