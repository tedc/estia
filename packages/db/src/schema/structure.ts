import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  integer,
  pgTable,
  smallint,
  text,
  unique,
} from 'drizzle-orm/pg-core';
import { sameSchool, tenantColumns, tenantKey } from './columns';
import { periodKindEnum, schoolLevelEnum, studyGroupKindEnum, teachingKindEnum } from './enums';
import { users } from './users';

/** Plesso or site of the school; a school can have several. */
export const campuses = pgTable(
  'campuses',
  {
    ...tenantColumns(),
    name: text('name').notNull(),
    // Codice meccanografico of the site, when it has its own.
    ministryCode: text('ministry_code'),
    address: text('address'),
    // The school level of the plesso (ORD-2), when it has one: a filter for the istituti
    // comprensivi and the starting value of its new classes. Null = several or not said.
    schoolLevel: schoolLevelEnum('school_level'),
  },
  (t) => [tenantKey('campuses', t)],
);

/** 1 September – 31 August by default, but dates are data. */
export const schoolYears = pgTable(
  'school_years',
  {
    ...tenantColumns(),
    // e.g. "2026/27"
    label: text('label').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    // First and last day of lessons (regional school calendar); null = not set yet.
    lessonsStartOn: date('lessons_start_on'),
    lessonsEndOn: date('lessons_end_on'),
  },
  (t) => [
    tenantKey('school_years', t),
    unique('school_years_label_unique').on(t.schoolId, t.label),
    check('school_years_dates_check', sql`${t.startsOn} < ${t.endsOn}`),
    check(
      'school_years_lessons_check',
      sql`(${t.lessonsStartOn} is null and ${t.lessonsEndOn} is null) or (${t.lessonsStartOn} is not null and ${t.lessonsEndOn} is not null and ${t.lessonsStartOn} >= ${t.startsOn} and ${t.lessonsEndOn} <= ${t.endsOn} and ${t.lessonsStartOn} < ${t.lessonsEndOn})`,
    ),
  ],
);

/** Assessment periods of a year (trimestre, quadrimestre, pentamestre…). */
export const periods = pgTable(
  'periods',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: periodKindEnum('kind').notNull(),
    ordinal: smallint('ordinal').notNull(),
    name: text('name').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
  },
  (t) => [
    tenantKey('periods', t),
    unique('periods_ordinal_unique').on(t.schoolYearId, t.ordinal),
    check('periods_dates_check', sql`${t.startsOn} < ${t.endsOn}`),
    sameSchool(
      'periods_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/** Indirizzo di studio, e.g. "Accoglienza turistica". */
export const courses = pgTable(
  'courses',
  {
    ...tenantColumns(),
    name: text('name').notNull(),
    ministryCode: text('ministry_code'),
    // A vocational course (istituto professionale, D.Lgs. 61/2017): its students have a PFI.
    vocational: boolean('vocational').notNull().default(false),
    // Liceo, istituto tecnico or professionale: it sets the PCTO minimum (L. 145/2018).
    pctoTrack: text('pcto_track'),
  },
  (t) => [
    tenantKey('courses', t),
    unique('courses_name_unique').on(t.schoolId, t.name),
    check(
      'courses_pcto_track_check',
      sql`${t.pctoTrack} is null or ${t.pctoTrack} in ('liceo', 'tecnico', 'professionale')`,
    ),
  ],
);

/**
 * A class in a given year: school level (ordine) + year of course + section, e.g. "4 B" of the
 * superiori. A section of the infanzia has no year of course (level null, ORD-1).
 */
export const classGroups = pgTable(
  'class_groups',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    courseId: text('course_id'),
    campusId: text('campus_id'),
    // The school level (ordine di scuola, ORD-1): the classes before ORD-2 are of the superiori.
    schoolLevel: schoolLevelEnum('school_level').notNull().default('secondaria_secondo_grado'),
    // Year of course; null only for a section of the infanzia. Ranges: SCHOOL_LEVEL_YEARS of
    // packages/domain/src/school-levels.ts, the same as class_groups_level_check.
    level: smallint('level'),
    section: text('section').notNull(),
    // Annual timetable in minutes (monte ore), for the validity of the year.
    annualMinutes: integer('annual_minutes'),
    // The teacher who coordinates the class and chairs its council for the principal.
    coordinatorId: text('coordinator_id').references(() => users.id),
  },
  (t) => [
    tenantKey('class_groups', t),
    // A «1 A» of the primaria and one of the media live together in an istituto comprensivo; two
    // sections «A» of the infanzia (level null) still collide: nulls are not distinct.
    unique('class_groups_name_unique')
      .on(t.schoolId, t.schoolYearId, t.schoolLevel, t.level, t.section)
      .nullsNotDistinct(),
    check(
      'class_groups_level_check',
      sql`(${t.schoolLevel} = 'infanzia' and ${t.level} is null) or (${t.level} is not null and (
        (${t.schoolLevel} in ('primaria', 'secondaria_secondo_grado') and ${t.level} between 1 and 5)
        or (${t.schoolLevel} = 'secondaria_primo_grado' and ${t.level} between 1 and 3)
        or (${t.schoolLevel} in ('cpia_alfabetizzazione', 'cpia_primo_livello') and ${t.level} between 1 and 2)
        or (${t.schoolLevel} = 'adulti_secondo_livello' and ${t.level} between 1 and 3)))`,
    ),
    sameSchool(
      'class_groups_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool('class_groups_course_fk', { schoolId: t.schoolId, column: t.courseId }, courses),
    sameSchool('class_groups_campus_fk', { schoolId: t.schoolId, column: t.campusId }, campuses),
  ],
);

/** Students taught together across or within classes (religion, languages, articulations). */
export const studyGroups = pgTable(
  'study_groups',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: studyGroupKindEnum('kind').notNull(),
    name: text('name').notNull(),
  },
  (t) => [
    tenantKey('study_groups', t),
    sameSchool(
      'study_groups_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

export const subjects = pgTable(
  'subjects',
  {
    ...tenantColumns(),
    name: text('name').notNull(),
    shortName: text('short_name'),
    // Ministry subject code, needed for report cards and data flows.
    ministryCode: text('ministry_code'),
  },
  (t) => [tenantKey('subjects', t), unique('subjects_name_unique').on(t.schoolId, t.name)],
);

/**
 * Cattedra: a teacher teaches a subject to a class, or to a study group of that class.
 * Dates bound substitutions (supplenze).
 */
export const teachings = pgTable(
  'teachings',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    classGroupId: text('class_group_id').notNull(),
    studyGroupId: text('study_group_id'),
    subjectId: text('subject_id').notNull(),
    kind: teachingKindEnum('kind').notNull().default('curricular'),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
  },
  (t) => [
    tenantKey('teachings', t),
    // Lets a row reference a teaching post together with its class (timetable_entries).
    unique('teachings_school_id_id_class_unique').on(t.schoolId, t.id, t.classGroupId),
    sameSchool(
      'teachings_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'teachings_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'teachings_study_group_fk',
      { schoolId: t.schoolId, column: t.studyGroupId },
      studyGroups,
    ),
    sameSchool('teachings_subject_fk', { schoolId: t.schoolId, column: t.subjectId }, subjects),
  ],
);
