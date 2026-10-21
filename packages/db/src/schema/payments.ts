import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { paymentPurposeEnum } from './enums';
import { students } from './people';
import { classGroups } from './structure';
import { fieldTrips } from './trips';
import { users } from './users';

/**
 * A pagoPA payment notice (avviso di pagamento): one debt position at the payment partner for one
 * student (the debtor, by codice fiscale), with the IUV and notice code the partner returned.
 * Never edited: paid once as the partner reports it, or cancelled with a reason (also at the
 * partner). The status «expired» is computed from the due date.
 */
export const paymentNotices = pgTable(
  'payment_notices',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    // The class of the student when the notice was issued: the state by class reads it.
    classGroupId: text('class_group_id'),
    // A field trip or study trip the notice is for (packages/db/src/schema/trips.ts).
    fieldTripId: text('field_trip_id'),
    purpose: paymentPurposeEnum('purpose').notNull(),
    // The causale: at most 140 characters for pagoPA.
    description: text('description').notNull(),
    amountCents: integer('amount_cents').notNull(),
    dueOn: date('due_on').notNull(),
    // The driver that holds the position (`fake` in development): the IUV is unique within it.
    gateway: text('gateway').notNull(),
    iuv: text('iuv').notNull(),
    noticeCode: text('notice_code').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    // What the partner reported: when it was paid and the payment's identifier (receipt).
    paidAt: timestamp('paid_at', { withTimezone: true }),
    paymentReference: text('payment_reference'),
    paymentRecordedAt: timestamp('payment_recorded_at', { withTimezone: true }),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('payment_notices', t),
    uniqueIndex('payment_notices_iuv_unique').on(t.schoolId, t.gateway, t.iuv),
    index('payment_notices_student_idx').on(t.studentId),
    index('payment_notices_class_idx').on(t.classGroupId),
    index('payment_notices_trip_idx').on(t.fieldTripId),
    check(
      'payment_notices_amount_check',
      sql`${t.amountCents} > 0 and ${t.amountCents} <= 1000000`,
    ),
    check(
      'payment_notices_description_check',
      sql`btrim(${t.description}) <> '' and char_length(${t.description}) <= 140`,
    ),
    check('payment_notices_iuv_check', sql`${t.iuv} ~ '^[0-9A-Za-z]{1,35}$'`),
    check('payment_notices_notice_code_check', sql`${t.noticeCode} ~ '^[0-9]{18}$'`),
    check(
      'payment_notices_payment_check',
      sql`(${t.paidAt} is null and ${t.paymentReference} is null and ${t.paymentRecordedAt} is null) or (${t.paidAt} is not null and ${t.paymentReference} is not null and btrim(${t.paymentReference}) <> '' and ${t.paymentRecordedAt} is not null)`,
    ),
    sameSchool(
      'payment_notices_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'payment_notices_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'payment_notices_field_trip_fk',
      { schoolId: t.schoolId, column: t.fieldTripId },
      fieldTrips,
    ),
  ],
);
