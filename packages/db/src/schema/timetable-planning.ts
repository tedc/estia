import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sameSchool, tenantColumns, tenantKey } from './columns';
import { schoolProfileEnum, timetableDraftStatusEnum } from './enums';
import { schoolYears, teachings } from './structure';
import { users } from './users';

/**
 * The data of the timetable generator (ORA-2). These are plans, not acts: a row is changed in
 * place while the timetable is being prepared, and every change is in `audit_log`. The timetable
 * in force (`timetable_entries`) keeps its own history and is never touched from here.
 */

/** The school week of a year for the generator: days, morning and afternoon hours, kind of school. */
export const timetableSettings = pgTable(
  'timetable_settings',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    // ISO weekdays: {1,2,3,4,5} for the short week.
    days: smallint('days').array().notNull(),
    morningSlots: smallint('morning_slots').notNull(),
    afternoonDays: smallint('afternoon_days').array().notNull().default(sql`'{}'`),
    afternoonSlots: smallint('afternoon_slots').notNull().default(0),
    profile: schoolProfileEnum('profile').notNull(),
    // Whether the school takes the teachers' wishes (desiderata) into account.
    acceptsWishes: boolean('accepts_wishes').notNull().default(false),
    // The school's rules for the wishes (ORA-5): the last day teachers write them (null = no
    // deadline), the kinds it takes, how many days at least a free day is chosen among.
    wishesDeadline: date('wishes_deadline'),
    wishKinds: text('wish_kinds').array().notNull().default(sql`'{free_day,start_from,end_by}'`),
    wishesMinFreeDays: smallint('wishes_min_free_days').notNull().default(1),
    // The school's own weights over those of the profile: {gap, block, repeat, wish, uneven}.
    weights: jsonb('weights'),
    updatedBy: text('updated_by')
      .notNull()
      .references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    tenantKey('timetable_settings', t),
    uniqueIndex('timetable_settings_year_unique').on(t.schoolId, t.schoolYearId),
    check(
      'timetable_settings_slots_check',
      sql`${t.morningSlots} between 1 and 8 and ${t.afternoonSlots} between 0 and 6
        and ${t.morningSlots} + ${t.afternoonSlots} <= 12`,
    ),
    check(
      'timetable_settings_wishes_check',
      sql`${t.wishesMinFreeDays} between 1 and 6
        and ${t.wishKinds} <@ '{free_day,start_from,end_by}'::text[]`,
    ),
    check(
      'timetable_settings_days_check',
      sql`cardinality(${t.days}) between 1 and 6 and ${t.days} <@ '{1,2,3,4,5,6}'::smallint[]
        and ${t.afternoonDays} <@ ${t.days}`,
    ),
    sameSchool(
      'timetable_settings_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/**
 * The weekly load of a teaching post for the generator: hours a week, the preferred block and the
 * rooms it may use (laboratories, gym). For a co-teaching post (`lab_codocent`) the hours are those
 * spent together with the curricular teacher.
 */
export const teachingLoads = pgTable(
  'teaching_loads',
  {
    ...tenantColumns(),
    teachingId: text('teaching_id').notNull(),
    weeklyHours: smallint('weekly_hours').notNull(),
    // 1 single hours spread over the week; 2 or 3 consecutive hours for a laboratory.
    blockSize: smallint('block_size'),
    maxPerDay: smallint('max_per_day'),
    // Resources of the school (`resources`), checked by the API: one per hour of the lesson.
    roomIds: text('room_ids').array().notNull().default(sql`'{}'`),
    updatedBy: text('updated_by')
      .notNull()
      .references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    tenantKey('teaching_loads', t),
    uniqueIndex('teaching_loads_teaching_unique').on(t.schoolId, t.teachingId),
    check('teaching_loads_hours_check', sql`${t.weeklyHours} between 1 and 40`),
    check(
      'teaching_loads_block_check',
      sql`${t.blockSize} is null or ${t.blockSize} between 1 and 3`,
    ),
    check(
      'teaching_loads_max_check',
      sql`${t.maxPerDay} is null or (${t.maxPerDay} between 1 and 8
        and (${t.blockSize} is null or ${t.blockSize} <= ${t.maxPerDay}))`,
    ),
    sameSchool(
      'teaching_loads_teaching_fk',
      { schoolId: t.schoolId, column: t.teachingId },
      teachings,
    ),
  ],
);

/**
 * What a teacher brings to the timetable of a year: the hours they are not at this school (another
 * school, part time: hard, recorded by the office), a daily maximum and the wishes (desiderata).
 */
export const teacherTimetableTerms = pgTable(
  'teacher_timetable_terms',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    // [{day, slot}], ISO weekday and slot of the school week.
    unavailable: jsonb('unavailable').notNull().default(sql`'[]'`),
    maxPerDay: smallint('max_per_day'),
    // Wishes: a free day among these, entry from this hour, exit by this hour.
    freeDayAmong: smallint('free_day_among').array().notNull().default(sql`'{}'`),
    startFrom: smallint('start_from'),
    endBy: smallint('end_by'),
    // When the wishes were last sent; null = no wishes.
    wishesSentAt: timestamp('wishes_sent_at', { withTimezone: true }),
    updatedBy: text('updated_by')
      .notNull()
      .references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    tenantKey('teacher_timetable_terms', t),
    uniqueIndex('teacher_timetable_terms_unique').on(t.schoolId, t.schoolYearId, t.teacherId),
    check(
      'teacher_timetable_terms_max_check',
      sql`${t.maxPerDay} is null or ${t.maxPerDay} between 1 and 8`,
    ),
    check(
      'teacher_timetable_terms_wish_check',
      sql`(${t.startFrom} is null or ${t.startFrom} between 1 and 12)
        and (${t.endBy} is null or ${t.endBy} between 1 and 12)
        and (${t.startFrom} is null or ${t.endBy} is null or ${t.startFrom} <= ${t.endBy})
        and ${t.freeDayAmong} <@ '{1,2,3,4,5,6}'::smallint[]`,
    ),
    sameSchool(
      'teacher_timetable_terms_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/**
 * Teaching posts the school holds at the same hours in a year (ORA-6): religion and its
 * alternative, two languages of open classes, the subjects of an articulation. Posts of the same
 * study group and subject are always together and need no set. Renamed and changed in place
 * (every change is in `audit_log`), archived, never deleted.
 */
export const timetableParallelSets = pgTable(
  'timetable_parallel_sets',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    name: text('name').notNull(),
    // Teaching posts (`teachings`) of the year, checked by the API: two or more.
    teachingIds: text('teaching_ids').array().notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    updatedBy: text('updated_by')
      .notNull()
      .references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    tenantKey('timetable_parallel_sets', t),
    index('timetable_parallel_sets_year_idx').on(t.schoolYearId),
    check(
      'timetable_parallel_sets_name_check',
      sql`length(${t.name}) between 1 and 120 and cardinality(${t.teachingIds}) between 2 and 60`,
    ),
    sameSchool(
      'timetable_parallel_sets_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/**
 * A draft of the timetable: the input of the generator taken from the data when it was asked
 * (so it can be generated again with the same seed), then the result written by the worker. Drafts
 * are compared by their costs; none touches the timetable in force.
 */
export const timetableDrafts = pgTable(
  'timetable_drafts',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    status: timetableDraftStatusEnum('status').notNull().default('queued'),
    seed: integer('seed').notNull(),
    iterations: integer('iterations').notNull(),
    // SolverInput of packages/domain, and the teaching posts behind each lesson.
    input: jsonb('input').notNull(),
    lessonPosts: jsonb('lesson_posts').notNull(),
    // SolverResult: placements, setup problems, violations, costs.
    result: jsonb('result'),
    error: text('error'),
    requestedBy: text('requested_by')
      .notNull()
      .references(() => users.id),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    // Published as the timetable in force from this date (ORA-4): its hours are in timetable_entries.
    publishedFrom: date('published_from'),
    publishedBy: text('published_by').references(() => users.id),
    // Hours locked by the presidenza (ORA-4): [{classId, day, slot}], kept when it regenerates.
    locked: jsonb('locked').notNull().default(sql`'[]'`),
    // The draft this one was regenerated from, with its locked hours as fixed hours.
    basedOn: text('based_on'),
    // The last change by hand (two hours swapped): the result holds the hours as they are now.
    editedAt: timestamp('edited_at', { withTimezone: true }),
    editedBy: text('edited_by').references(() => users.id),
  },
  (t) => [
    tenantKey('timetable_drafts', t),
    sameSchool('timetable_drafts_based_on_fk', { schoolId: t.schoolId, column: t.basedOn }, t),
    index('timetable_drafts_year_idx').on(t.schoolYearId),
    index('timetable_drafts_running_idx').on(t.startedAt).where(sql`${t.status} = 'running'`),
    index('timetable_drafts_queued_idx').on(t.status).where(sql`${t.status} = 'queued'`),
    check('timetable_drafts_iterations_check', sql`${t.iterations} between 1000 and 5000000`),
    sameSchool(
      'timetable_drafts_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);
