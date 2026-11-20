import { sql } from 'drizzle-orm';
import { check, date, foreignKey, pgTable, smallint, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { campuses, classGroups, teachings } from './structure';
import { users } from './users';

/**
 * The link of a plesso to the day's cover sheet (SUB-9), for the porter's phone without a personal
 * account. Only the SHA-256 of the code is kept: the code is shown once to the presidenza, which
 * changes it when it wants (the old link is cancelled, a new one written). One standing link per
 * plesso. Every opening is a row of `audit_log` (`cover_sheet.public_open`).
 */
export const coverSheetLinks = pgTable(
  'cover_sheet_links',
  {
    ...tenantColumns(),
    campusId: text('campus_id').notNull(),
    codeHash: text('code_hash').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('cover_sheet_links', t),
    sameSchool(
      'cover_sheet_links_campus_fk',
      { schoolId: t.schoolId, column: t.campusId },
      campuses,
    ),
    uniqueIndex('cover_sheet_links_standing_unique')
      .on(t.schoolId, t.campusId)
      .where(sql`${t.cancelledAt} is null`),
    uniqueIndex('cover_sheet_links_code_hash_unique').on(t.codeHash),
    check('cover_sheet_links_code_hash_check', sql`${t.codeHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

/**
 * «Classe vigilata da me» (SUB-9): a collaboratore scolastico watches a class in an hour left
 * uncovered, until someone arrives; the presidenza sees it on the cover dashboard. An act: taken
 * back with a reason, never deleted. One standing mark per hour of a teaching post.
 */
export const coverSupervisions = pgTable(
  'cover_supervisions',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    // The absent teacher's teaching post, as on the dashboard and in `substitutions`.
    teachingId: text('teaching_id').notNull(),
    date: date('date').notNull(),
    slot: smallint('slot').notNull(),
    supervisedBy: text('supervised_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('cover_supervisions', t),
    uniqueIndex('cover_supervisions_standing_unique')
      .on(t.schoolId, t.teachingId, t.date, t.slot)
      .where(sql`${t.cancelledAt} is null`),
    check('cover_supervisions_slot_check', sql`${t.slot} between 1 and 12`),
    sameSchool(
      'cover_supervisions_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    foreignKey({
      name: 'cover_supervisions_teaching_fk',
      columns: [t.schoolId, t.teachingId, t.classGroupId],
      foreignColumns: [teachings.schoolId, teachings.id, teachings.classGroupId],
    }),
  ],
);
