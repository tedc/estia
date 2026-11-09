import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import {
  cancellationColumns,
  paperRecordColumns,
  sameSchool,
  tenantColumns,
  tenantKey,
} from './columns';
import { deferredOutcomeEnum, finalOutcomeEnum } from './enums';
import { students } from './people';
import { classGroups, periods, subjects } from './structure';
import { users } from './users';

/**
 * The scrutinio of a class for a period. Open while the council works; closing it is the act:
 * after `closed_at` nothing in it can change (triggers in migration 0018).
 */
export const scrutinies = pgTable(
  'scrutinies',
  {
    ...tenantColumns(),
    periodId: text('period_id').notNull(),
    classGroupId: text('class_group_id').notNull(),
    // The last period of the year: final scrutinio, where the school credit is assigned.
    isFinal: boolean('is_final').notNull(),
    openedBy: text('opened_by')
      .notNull()
      .references(() => users.id),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedBy: text('closed_by').references(() => users.id),
    // The tabellone published to the families of the class (SCR-3): once, after closing, by the
    // chair of the council; never withdrawn nor rewritten (trigger in the migration).
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: text('published_by').references(() => users.id),
  },
  (t) => [
    tenantKey('scrutinies', t),
    check(
      'scrutinies_published_check',
      sql`${t.publishedAt} is null or (${t.closedAt} is not null and ${t.publishedBy} is not null and ${t.publishedAt} >= ${t.closedAt})`,
    ),
    unique('scrutinies_period_class_unique').on(t.schoolId, t.periodId, t.classGroupId),
    sameSchool('scrutinies_period_fk', { schoolId: t.schoolId, column: t.periodId }, periods),
    sameSchool(
      'scrutinies_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/** A student's grade in a subject: the computed average, and the proposal the teacher confirms. */
export const scrutinyGrades = pgTable(
  'scrutiny_grades',
  {
    schoolId: tenantColumns().schoolId,
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    subjectId: text('subject_id').notNull(),
    // Weighted average of the period's grades when the scrutinio was opened or last recalculated
    // by the council chair (SCR-1); null = no grades.
    average: numeric('average', { precision: 4, scale: 2 }),
    proposedGrade: smallint('proposed_grade'),
    // The teacher who confirmed or changed the proposal by hand; null = the computed one.
    updatedBy: text('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
    // When the chair last recalculated the proposals; null = as computed at the opening.
    recomputedAt: timestamp('recomputed_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.scrutinyId, t.studentId, t.subjectId] }),
    check(
      'scrutiny_grades_grade_check',
      sql`${t.proposedGrade} is null or ${t.proposedGrade} between 1 and 10`,
    ),
    sameSchool(
      'scrutiny_grades_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'scrutiny_grades_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'scrutiny_grades_subject_fk',
      { schoolId: t.schoolId, column: t.subjectId },
      subjects,
    ),
  ],
);

/** Per student: behaviour grade decided by the council; final average and credit at closing. */
export const scrutinyStudents = pgTable(
  'scrutiny_students',
  {
    schoolId: tenantColumns().schoolId,
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    behaviourGrade: smallint('behaviour_grade'),
    finalAverage: numeric('final_average', { precision: 4, scale: 2 }),
    credit: smallint('credit'),
    // Final scrutinio only: the council's decision, with its motivation when the law asks one.
    outcome: finalOutcomeEnum('outcome'),
    outcomeMotivation: text('outcome_motivation'),
    // Religion (IRC) or the alternative activity: a judgement of the school's scale, never a
    // grade nor part of the average (DPR 122/2009, art. 2, c. 4-5); the kind is the student's
    // choice of the year when it was written (SCR-2).
    religionKind: text('religion_kind'),
    religionJudgement: text('religion_judgement'),
    updatedBy: text('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.scrutinyId, t.studentId] }),
    check(
      'scrutiny_students_religion_check',
      sql`(${t.religionKind} is null and ${t.religionJudgement} is null) or (${t.religionKind} is not null and ${t.religionJudgement} is not null and ${t.religionKind} in ('catholic_religion', 'alternative_activity') and btrim(${t.religionJudgement}) <> '')`,
    ),
    check(
      'scrutiny_students_behaviour_check',
      sql`${t.behaviourGrade} is null or ${t.behaviourGrade} between 1 and 10`,
    ),
    check(
      'scrutiny_students_credit_check',
      sql`${t.credit} is null or ${t.credit} between 7 and 15`,
    ),
    sameSchool(
      'scrutiny_students_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'scrutiny_students_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/**
 * A debt (carenza) of a suspended judgement: a subject with an insufficient grade the student
 * recovers before the next year. Written while the final scrutinio is open, frozen with it.
 */
export const scrutinyDebts = pgTable(
  'scrutiny_debts',
  {
    ...tenantColumns(),
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    subjectId: text('subject_id').notNull(),
    // The grade of the scrutinio in that subject.
    grade: smallint('grade').notNull(),
    // What to recover (gaps, contents), for the family and the recovery course.
    note: text('note'),
  },
  (t) => [
    tenantKey('scrutiny_debts', t),
    unique('scrutiny_debts_unique').on(t.scrutinyId, t.studentId, t.subjectId),
    index('scrutiny_debts_student_idx').on(t.studentId),
    check('scrutiny_debts_grade_check', sql`${t.grade} between 1 and 5`),
    sameSchool(
      'scrutiny_debts_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'scrutiny_debts_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'scrutiny_debts_subject_fk',
      { schoolId: t.schoolId, column: t.subjectId },
      subjects,
    ),
  ],
);

/** The result of the recovery test of a debt: an act, one standing per debt. */
export const recoveryResults = pgTable(
  'recovery_results',
  {
    ...tenantColumns(),
    debtId: text('debt_id').notNull(),
    heldOn: date('held_on').notNull(),
    grade: smallint('grade').notNull(),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('recovery_results', t),
    uniqueIndex('recovery_results_debt_unique').on(t.debtId).where(sql`${t.cancelledAt} is null`),
    check('recovery_results_grade_check', sql`${t.grade} between 1 and 10`),
    sameSchool(
      'recovery_results_debt_fk',
      { schoolId: t.schoolId, column: t.debtId },
      scrutinyDebts,
    ),
  ],
);

/**
 * The declaration that a student will not use the recovery course the school organises for a
 * debt (O.M. 92/2007, art. 7; REC-2): the student still sits the recovery test. Who declared
 * (a guardian, the student of age, the office for one delivered on paper) and on which day. An
 * act: one standing per debt, cancelled with a reason, never edited.
 */
export const recoveryOptOuts = pgTable(
  'recovery_opt_outs',
  {
    ...tenantColumns(),
    debtId: text('debt_id').notNull(),
    declaredOn: date('declared_on').notNull(),
    declarer: text('declarer').notNull(),
    declaredBy: text('declared_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('recovery_opt_outs', t),
    uniqueIndex('recovery_opt_outs_debt_unique').on(t.debtId).where(sql`${t.cancelledAt} is null`),
    check(
      'recovery_opt_outs_declarer_check',
      sql`${t.declarer} in ('guardian', 'student', 'office')`,
    ),
    sameSchool(
      'recovery_opt_outs_debt_fk',
      { schoolId: t.schoolId, column: t.debtId },
      scrutinyDebts,
    ),
  ],
);

/**
 * The elaborato critico di cittadinanza attiva of a student suspended with 6 in behaviour
 * (L. 150/2024): its topic and the council's evaluation, recorded after the scrutinio closed.
 * The September outcome needs it. An act: cancelled, never edited.
 */
export const citizenshipEssays = pgTable(
  'citizenship_essays',
  {
    ...tenantColumns(),
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    topic: text('topic').notNull(),
    heldOn: date('held_on').notNull(),
    grade: smallint('grade').notNull(),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('citizenship_essays', t),
    uniqueIndex('citizenship_essays_unique')
      .on(t.scrutinyId, t.studentId)
      .where(sql`${t.cancelledAt} is null`),
    check('citizenship_essays_grade_check', sql`${t.grade} between 1 and 10`),
    check('citizenship_essays_topic_check', sql`btrim(${t.topic}) <> ''`),
    check('citizenship_essays_note_check', sql`${t.note} is null or btrim(${t.note}) <> ''`),
    sameSchool(
      'citizenship_essays_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'citizenship_essays_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/**
 * The completion of the final scrutinio for a suspended student, after the recovery tests:
 * admitted or not, with the final average and (years III–IV) the credit. An act.
 */
export const deferredOutcomes = pgTable(
  'deferred_outcomes',
  {
    ...tenantColumns(),
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    outcome: deferredOutcomeEnum('outcome').notNull(),
    motivation: text('motivation'),
    finalAverage: numeric('final_average', { precision: 4, scale: 2 }),
    credit: smallint('credit'),
    decidedOn: date('decided_on').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('deferred_outcomes', t),
    uniqueIndex('deferred_outcomes_unique')
      .on(t.scrutinyId, t.studentId)
      .where(sql`${t.cancelledAt} is null`),
    check(
      'deferred_outcomes_motivation_check',
      sql`${t.outcome} = 'admitted' or (${t.motivation} is not null and btrim(${t.motivation}) <> '')`,
    ),
    check(
      'deferred_outcomes_credit_check',
      sql`${t.credit} is null or ${t.credit} between 7 and 15`,
    ),
    sameSchool(
      'deferred_outcomes_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'deferred_outcomes_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/**
 * The minutes (verbale) of a scrutinio, one row per version, never edited. A version is approved
 * once; after that no new version (trigger in the migration).
 */
export const scrutinyMinutes = pgTable(
  'scrutiny_minutes',
  {
    ...tenantColumns(),
    scrutinyId: text('scrutiny_id').notNull(),
    version: smallint('version').notNull(),
    body: text('body').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedBy: text('approved_by').references(() => users.id),
  },
  (t) => [
    tenantKey('scrutiny_minutes', t),
    unique('scrutiny_minutes_version_unique').on(t.scrutinyId, t.version),
    uniqueIndex('scrutiny_minutes_approved_unique')
      .on(t.scrutinyId)
      .where(sql`${t.approvedAt} is not null`),
    check('scrutiny_minutes_body_check', sql`btrim(${t.body}) <> ''`),
    sameSchool(
      'scrutiny_minutes_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
  ],
);

/**
 * The family confirms in the register that it has seen the pagella of a closed scrutinio (HYB-10):
 * who confirmed (a guardian, or the student of age) and when. Written once per person, never
 * changed nor deleted; the first confirmation counts for the class summary.
 */
export const reportCardAcknowledgements = pgTable(
  'report_card_acknowledgements',
  {
    ...tenantColumns(),
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    acknowledgedBy: text('acknowledged_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('report_card_acknowledgements', t),
    uniqueIndex('report_card_acknowledgements_person_unique').on(
      t.schoolId,
      t.scrutinyId,
      t.studentId,
      t.acknowledgedBy,
    ),
    sameSchool(
      'report_card_acknowledgements_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'report_card_acknowledgements_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/**
 * The pagella handed over on paper and signed by a guardian (HYB-10): the office records which
 * guardian signed and the date written on the sheet; `paperRecordColumns()` say who recorded it
 * and when, cancelled with a reason and never deleted. At most one standing record per pagella;
 * the scanned sheet is an attachment `report_card_receipt` of the record (optional).
 */
export const reportCardPaperReceipts = pgTable(
  'report_card_paper_receipts',
  {
    ...tenantColumns(),
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    guardianId: text('guardian_id')
      .notNull()
      .references(() => users.id),
    signedOn: date('signed_on').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('report_card_paper_receipts', t),
    uniqueIndex('report_card_paper_receipts_standing_unique')
      .on(t.schoolId, t.scrutinyId, t.studentId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'report_card_paper_receipts_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'report_card_paper_receipts_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
