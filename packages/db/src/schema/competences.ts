import { sql } from 'drizzle-orm';
import { check, date, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { students } from './people';
import { classGroups, schoolYears } from './structure';
import { users } from './users';

/**
 * A model of the certification of competences (axes, competences, levels), as data: the school
 * starts from the default of the domain or defines its own. Retired by cancellation.
 */
export const competenceModels = pgTable(
  'competence_models',
  {
    ...tenantColumns(),
    name: text('name').notNull(),
    // The legal source the school follows, e.g. «DM 9/2010».
    reference: text('reference').notNull(),
    definition: jsonb('definition').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('competence_models', t),
    check('competence_models_name_check', sql`btrim(${t.name}) <> ''`),
  ],
);

/**
 * The certificate of a student for a school year: a level per axis, decided by the class council,
 * issued (signed) once by the principal. An act: cancelled, never edited.
 */
export const competenceCertificates = pgTable(
  'competence_certificates',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    classGroupId: text('class_group_id').notNull(),
    modelId: text('model_id').notNull(),
    levels: jsonb('levels').notNull(),
    motivations: jsonb('motivations').notNull().default({}),
    decidedOn: date('decided_on').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    issuedBy: text('issued_by').references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('competence_certificates', t),
    uniqueIndex('competence_certificates_unique')
      .on(t.studentId, t.schoolYearId)
      .where(sql`${t.cancelledAt} is null`),
    check(
      'competence_certificates_issued_check',
      sql`(${t.issuedAt} is null) = (${t.issuedBy} is null)`,
    ),
    sameSchool(
      'competence_certificates_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'competence_certificates_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'competence_certificates_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'competence_certificates_model_fk',
      { schoolId: t.schoolId, column: t.modelId },
      competenceModels,
    ),
  ],
);
