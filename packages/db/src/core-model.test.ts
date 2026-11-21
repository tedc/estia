import { newId } from '@registro/domain';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import {
  assessments,
  attendanceEvents,
  authAccounts,
  authRateLimits,
  authSessions,
  authSignInFailures,
  authTwoFactors,
  classEvents,
  classGroups,
  communicationRecipients,
  communications,
  disciplinaryMeasures,
  grades,
  homeworkAssignments,
  justifications,
  lessonSignatures,
  lessons,
  lessonTags,
  meetingBookings,
  meetingSlots,
  memberships,
  outOfClassActivities,
  pctoActivities,
  periods,
  religionChoices,
  schools,
  scrutinies,
  scrutinyGrades,
  scrutinyStudents,
  slotTimes,
  standingPermissions,
  studentHealthNotes,
  studentPlans,
  students,
  substitutions,
  teachings,
  timetableEntries,
  users,
} from './schema';
import { withTenant } from './tenant';

// Tables that hold no school data and need no school_id policy.
const GLOBAL_TABLES = [
  'access_log',
  'auth_accounts',
  'auth_rate_limits',
  'auth_sessions',
  'auth_sign_in_failures',
  'auth_two_factors',
  'auth_verifications',
  'schools',
  'users',
];

describe.skipIf(!HAS_TEST_DATABASE)('core model', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  describe('every table is protected', () => {
    it('has RLS enabled and forced on every table', async () => {
      const result = await dbs.owner.execute<{ relname: string }>(sql`
        select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and not (c.relrowsecurity and c.relforcerowsecurity)`);
      expect(result.rows.map((r) => r.relname)).toEqual([]);
    });

    it('has a school_id policy on every tenant table', async () => {
      const result = await dbs.owner.execute<{ table_name: string }>(sql`
        select c.table_name from information_schema.columns c
        where c.table_schema = 'public' and c.column_name = 'school_id'
          and not exists (
            select 1 from pg_policies p
            where p.schemaname = 'public' and p.tablename = c.table_name
              and p.qual like '%school_id%' and p.with_check like '%school_id%')`);
      expect(result.rows.map((r) => r.table_name)).toEqual([]);
    });

    it('lists the only tables without school_id', async () => {
      const result = await dbs.owner.execute<{ relname: string }>(sql`
        select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and not exists (select 1 from information_schema.columns col
            where col.table_schema = 'public' and col.table_name = c.relname and col.column_name = 'school_id')
        order by 1`);
      expect(result.rows.map((r) => r.relname)).toEqual(GLOBAL_TABLES);
    });
  });

  describe('isolation between schools', () => {
    it("never shows another school's students", async () => {
      const visible = await withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(students));
      expect(visible.map((s) => s.id)).toEqual([a.student.id]);
    });

    it("refuses a row of this school pointing at another school's student", async () => {
      const reason = await databaseErrorOf(
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx.insert(grades).values(gradeOf(a, { studentId: b.student.id })),
        ),
      );
      expect(reason).toMatch(/foreign key/);
    });

    it('shows a user only through a membership of the current school', async () => {
      const inA = await withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(users));
      expect(inA.map((u) => u.id)).toEqual([a.teacher.id]);
    });
  });

  describe('sign-in is separate from school data', () => {
    it('hides the limits of sign-in from the application role (SEC-3)', async () => {
      for (const table of [authRateLimits, authSignInFailures])
        expect(
          await databaseErrorOf(
            withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(table)),
          ),
        ).toMatch(/permission denied/);
      await dbs.auth.db.select().from(authSignInFailures);
    });

    it('hides sessions and accounts from the application role', async () => {
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(authSessions)),
        ),
      ).toMatch(/permission denied/);
    });

    it('hides the authenticator apps from the application role (SEC-4)', async () => {
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(authTwoFactors)),
        ),
      ).toMatch(/permission denied/);
      expect(await dbs.auth.db.select().from(authTwoFactors).limit(1)).toBeInstanceOf(Array);
    });

    it('keeps one SPID and one CIE identity per person (SEC-1)', async () => {
      const link = (providerId: string, accountId: string) =>
        dbs.auth.db.insert(authAccounts).values({
          id: newId('authAccount'),
          userId: a.teacher.id,
          providerId,
          accountId,
        });
      await link('spid', `sub-${newId('user')}`);
      await link('cie', `sub-${newId('user')}`);
      expect(await databaseErrorOf(link('spid', `sub-${newId('user')}`))).toMatch(/unique/);
    });

    it('hides school data from the auth role', async () => {
      expect(await databaseErrorOf(dbs.auth.db.select().from(students))).toMatch(
        /permission denied/,
      );
      expect(await databaseErrorOf(dbs.auth.db.select().from(memberships))).toMatch(
        /permission denied/,
      );
    });

    it('lets the auth role find any user, before a school is chosen', async () => {
      const found = await dbs.auth.db.select().from(users).where(eq(users.id, a.teacher.id));
      expect(found).toHaveLength(1);
    });

    it("lists one user's schools and roles, and only theirs", async () => {
      await dbs.owner.insert(memberships).values({
        id: newId('membership'),
        schoolId: b.school.id,
        userId: a.teacher.id,
        role: 'guardian',
      });
      const result = await dbs.app.db.execute<{ school_id: string; role: string }>(
        sql`select school_id, role from registro_memberships_of(${a.teacher.id})`,
      );
      expect(result.rows).toEqual(
        expect.arrayContaining([
          { school_id: a.school.id, role: 'teacher' },
          { school_id: b.school.id, role: 'guardian' },
        ]),
      );
      expect(result.rows).toHaveLength(2);
    });

    it('denies the membership function to the auth role', async () => {
      expect(
        await databaseErrorOf(
          dbs.auth.db.execute(sql`select * from registro_memberships_of(${a.teacher.id})`),
        ),
      ).toMatch(/permission denied/);
    });
  });

  describe('register acts', () => {
    it('cannot be deleted or edited', async () => {
      const grade = gradeOf(a);
      await withTenant(dbs.app.db, a.school.id, (tx) => tx.insert(grades).values(grade));
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.update(grades).set({ value: '10' }).where(eq(grades.id, grade.id)),
          ),
        ),
      ).toMatch(/permission denied/);
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.delete(grades).where(eq(grades.id, grade.id)),
          ),
        ),
      ).toMatch(/permission denied/);
    });

    it('are cancelled once, with author and reason', async () => {
      const grade = gradeOf(a);
      await withTenant(dbs.app.db, a.school.id, (tx) => tx.insert(grades).values(grade));
      const cancel = (reason: string) =>
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx
            .update(grades)
            .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: reason })
            .where(eq(grades.id, grade.id)),
        );

      expect(await databaseErrorOf(cancel('  '))).toMatch(/requires author and reason/);
      expect(await databaseErrorOf(cancel('voto inserito allo studente sbagliato'))).toBe(
        'no error',
      );
      expect(await databaseErrorOf(cancel('di nuovo'))).toMatch(/already cancelled/);
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx
              .update(grades)
              .set({ cancelledAt: null, cancelledBy: null, cancellationReason: null })
              .where(eq(grades.id, grade.id)),
          ),
        ),
      ).toMatch(/already cancelled/);
    });

    it('accepts a justification once', async () => {
      const eventId = newId('absence');
      const justificationId = newId('justification');
      await withTenant(dbs.app.db, a.school.id, async (tx) => {
        await tx.insert(attendanceEvents).values({
          id: eventId,
          schoolId: a.school.id,
          studentId: a.student.id,
          date: '2026-10-19',
          kind: 'absence',
          recordedBy: a.teacher.id,
        });
        await tx.insert(justifications).values({
          id: justificationId,
          schoolId: a.school.id,
          attendanceEventId: eventId,
          justifiedBy: a.teacher.id,
          reason: 'motivi di salute',
        });
      });
      const accept = () =>
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx
            .update(justifications)
            .set({ acceptedBy: a.teacher.id, acceptedAt: new Date() })
            .where(eq(justifications.id, justificationId)),
        );
      expect(await databaseErrorOf(accept())).toBe('no error');
      expect(await databaseErrorOf(accept())).toMatch(/already accepted/);
    });

    it('requires minutes for late entries and none for full-day absences', async () => {
      const event = (kind: 'absence' | 'late_entry', minutes: number | null) =>
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx.insert(attendanceEvents).values({
            id: newId('absence'),
            schoolId: a.school.id,
            studentId: a.student.id,
            date: '2026-10-19',
            kind,
            minutes,
            recordedBy: a.teacher.id,
          }),
        );
      expect(await databaseErrorOf(event('late_entry', null))).toMatch(
        /attendance_events_minutes_check/,
      );
      expect(await databaseErrorOf(event('absence', 30))).toMatch(
        /attendance_events_minutes_check/,
      );
      expect(await databaseErrorOf(event('late_entry', 15))).toBe('no error');
    });
  });

  describe('attendance with clock times', () => {
    it('keeps clock time and authorisation to late entries and early exits', async () => {
      const event = (overrides: Partial<typeof attendanceEvents.$inferInsert>) =>
        databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.insert(attendanceEvents).values({
              id: newId('absence'),
              schoolId: a.school.id,
              studentId: a.student.id,
              date: '2026-10-21',
              kind: 'late_entry',
              minutes: 10,
              recordedBy: a.teacher.id,
              ...overrides,
            }),
          ),
        );
      expect(await event({ kind: 'absence', minutes: null, clockTime: '08:10' })).toMatch(
        /attendance_events_clock_check/,
      );
      expect(await event({ authorisation: 'teacher' })).toMatch(
        /attendance_events_authorisation_check/,
      );
      expect(await event({ authorisedBy: a.teacher.id })).toMatch(
        /attendance_events_authorisation_check/,
      );
      expect(
        await event({ clockTime: '08:10', authorisation: 'teacher', authorisedBy: a.teacher.id }),
      ).toBe('no error');
      // Rows written before clock times existed stay valid.
      expect(await event({})).toBe('no error');
    });

    it('ends a bell time only earlier, and refuses an hour ending before it starts', async () => {
      const id = newId('slotTime');
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      const row = { id, schoolId: a.school.id, slot: 1, validFrom: '2026-09-14' };
      expect(
        await run((tx) =>
          tx.insert(slotTimes).values({ ...row, startsAt: '09:00', endsAt: '08:00' }),
        ),
      ).toMatch(/slot_times_order_check/);
      await run((tx) =>
        tx.insert(slotTimes).values({ ...row, startsAt: '08:00', endsAt: '08:55' }),
      );
      const end = (validTo: string | null) =>
        run((tx) => tx.update(slotTimes).set({ validTo }).where(eq(slotTimes.id, id)));
      expect(await end('2027-01-31')).toBe('no error');
      expect(await end('2027-03-31')).toMatch(/only end earlier/);
      expect(
        await run((tx) =>
          tx.update(slotTimes).set({ startsAt: '08:10' }).where(eq(slotTimes.id, id)),
        ),
      ).toMatch(/permission denied/);
    });
  });

  describe('out of class', () => {
    it('checks hours and note, stays in its school, and is cancelled, not edited', async () => {
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      const row = (overrides: Partial<typeof outOfClassActivities.$inferInsert> = {}) => ({
        id: newId('outOfClass'),
        schoolId: a.school.id,
        studentId: a.student.id,
        date: '2026-10-21',
        fromSlot: 2,
        toSlot: 3,
        kind: 'pcto' as const,
        recordedBy: a.teacher.id,
        ...overrides,
      });
      expect(await run((tx) => tx.insert(outOfClassActivities).values(row({ toSlot: 1 })))).toMatch(
        /out_of_class_activities_slots_check/,
      );
      expect(
        await run((tx) => tx.insert(outOfClassActivities).values(row({ kind: 'other' }))),
      ).toMatch(/out_of_class_activities_note_check/);
      expect(
        await run((tx) => tx.insert(outOfClassActivities).values(row({ studentId: b.student.id }))),
      ).toMatch(/foreign key/);
      const valid = row();
      expect(await run((tx) => tx.insert(outOfClassActivities).values(valid))).toBe('no error');
      expect(
        await run((tx) =>
          tx
            .update(outOfClassActivities)
            .set({ toSlot: 5 })
            .where(eq(outOfClassActivities.id, valid.id)),
        ),
      ).toMatch(/permission denied/);
    });
  });

  describe('religion choices and standing permissions', () => {
    const run = (work: Parameters<typeof withTenant>[2]) =>
      databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

    it('keeps one standing religion choice per student and year', async () => {
      const choice = () => ({
        id: newId('religionChoice'),
        schoolId: a.school.id,
        studentId: a.student.id,
        schoolYearId: a.year.id,
        choice: 'alternative_activity' as const,
        recordedBy: a.teacher.id,
      });
      const first = choice();
      expect(await run((tx) => tx.insert(religionChoices).values(first))).toBe('no error');
      expect(await run((tx) => tx.insert(religionChoices).values(choice()))).toMatch(
        /religion_choices_standing_unique/,
      );
      await run((tx) =>
        tx
          .update(religionChoices)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errata' })
          .where(eq(religionChoices.id, first.id)),
      );
      expect(await run((tx) => tx.insert(religionChoices).values(choice()))).toBe('no error');
    });

    it('checks weekdays, and ties permission events to a permission', async () => {
      const permission = (weekdays: number[]) => ({
        id: newId('standingPermission'),
        schoolId: a.school.id,
        studentId: a.student.id,
        kind: 'early_exit' as const,
        weekdays,
        clockTime: '12:30',
        startsOn: '2026-10-01',
        endsOn: '2027-06-10',
        reason: 'trasporto',
        grantedBy: a.teacher.id,
      });
      expect(await run((tx) => tx.insert(standingPermissions).values(permission([])))).toMatch(
        /standing_permissions_weekdays_check/,
      );
      expect(await run((tx) => tx.insert(standingPermissions).values(permission([1, 8])))).toMatch(
        /standing_permissions_weekdays_check/,
      );
      const valid = permission([1, 3]);
      expect(await run((tx) => tx.insert(standingPermissions).values(valid))).toBe('no error');
      const event = (overrides: Partial<typeof attendanceEvents.$inferInsert>) =>
        run((tx) =>
          tx.insert(attendanceEvents).values({
            id: newId('absence'),
            schoolId: a.school.id,
            studentId: a.student.id,
            date: '2026-10-21',
            kind: 'early_exit',
            minutes: 30,
            recordedBy: a.teacher.id,
            ...overrides,
          }),
        );
      expect(await event({ standingPermissionId: valid.id })).toMatch(
        /attendance_events_permission_check/,
      );
      expect(
        await event({ authorisation: 'standing_permission', authorisedBy: a.teacher.id }),
      ).toMatch(/attendance_events_permission_check/);
      expect(
        await event({
          authorisation: 'standing_permission',
          authorisedBy: a.teacher.id,
          standingPermissionId: valid.id,
        }),
      ).toBe('no error');
    });
  });

  describe('agenda', () => {
    it('keeps planned assessments: no delete, no edit, cancelled once', async () => {
      const assessment = assessmentOf(a);
      await withTenant(dbs.app.db, a.school.id, (tx) => tx.insert(assessments).values(assessment));
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.delete(assessments).where(eq(assessments.id, assessment.id)),
          ),
        ),
      ).toMatch(/permission denied/);
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx
              .update(assessments)
              .set({ date: '2026-10-23' })
              .where(eq(assessments.id, assessment.id)),
          ),
        ),
      ).toMatch(/permission denied/);
      const cancel = () =>
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx
            .update(assessments)
            .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'gita' })
            .where(eq(assessments.id, assessment.id)),
        );
      expect(await databaseErrorOf(cancel())).toBe('no error');
      expect(await databaseErrorOf(cancel())).toMatch(/already cancelled/);
    });

    it("refuses an assessment for another school's class", async () => {
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.insert(assessments).values(assessmentOf(a, { classGroupId: b.classGroup.id })),
          ),
        ),
      ).toMatch(/foreign key/);
    });

    it('refuses limits that are not positive', async () => {
      expect(
        await databaseErrorOf(
          dbs.owner
            .update(schools)
            .set({ maxAssessmentsPerDay: 0 })
            .where(eq(schools.id, a.school.id)),
        ),
      ).toMatch(/schools_max_assessments_per_day_check/);
      expect(
        await databaseErrorOf(
          dbs.owner
            .update(schools)
            .set({ maxAssessmentsPerWeek: 0 })
            .where(eq(schools.id, a.school.id)),
        ),
      ).toMatch(/schools_max_assessments_per_week_check/);
    });
  });

  describe('communications', () => {
    it('records a read receipt once and never moves it', async () => {
      const id = newId('communication');
      await withTenant(dbs.app.db, a.school.id, async (tx) => {
        await tx.insert(communications).values({
          id,
          schoolId: a.school.id,
          authorId: a.teacher.id,
          scope: 'people',
          title: 'Uscita didattica',
          body: 'Si parte alle 8.',
        });
        await tx
          .insert(communicationRecipients)
          .values({ schoolId: a.school.id, communicationId: id, userId: a.teacher.id });
      });
      const read = (readAt: Date | null) =>
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx
            .update(communicationRecipients)
            .set({ readAt })
            .where(eq(communicationRecipients.communicationId, id)),
        );
      expect(await databaseErrorOf(read(null))).toMatch(/requires a time/);
      expect(await databaseErrorOf(read(new Date()))).toBe('no error');
      expect(await databaseErrorOf(read(new Date()))).toMatch(/already read/);
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.update(communications).set({ title: 'Cambiato' }).where(eq(communications.id, id)),
          ),
        ),
      ).toMatch(/permission denied/);
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx
              .delete(communicationRecipients)
              .where(eq(communicationRecipients.communicationId, id)),
          ),
        ),
      ).toMatch(/permission denied/);
    });

    it('requires the class exactly for class communications', async () => {
      const insert = (scope: 'class' | 'school', classGroupId: string | null) =>
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx.insert(communications).values({
            id: newId('communication'),
            schoolId: a.school.id,
            authorId: a.teacher.id,
            scope,
            classGroupId,
            title: 'Avviso',
            body: 'Testo',
          }),
        );
      expect(await databaseErrorOf(insert('class', null))).toMatch(/communications_class_check/);
      expect(await databaseErrorOf(insert('school', a.classGroup.id))).toMatch(
        /communications_class_check/,
      );
      expect(await databaseErrorOf(insert('class', b.classGroup.id))).toMatch(/foreign key/);
      expect(await databaseErrorOf(insert('class', a.classGroup.id))).toBe('no error');
    });
  });

  describe('class register annotations', () => {
    it('ties a communication to its kind, checks hours, and is never edited', async () => {
      const communicationId = newId('communication');
      await withTenant(dbs.app.db, a.school.id, (tx) =>
        tx.insert(communications).values({
          id: communicationId,
          schoolId: a.school.id,
          authorId: a.teacher.id,
          scope: 'school',
          title: 'Sciopero',
          body: 'Testo',
        }),
      );
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      const event = (overrides: Partial<typeof classEvents.$inferInsert>) => ({
        id: newId('classEvent'),
        schoolId: a.school.id,
        classGroupId: a.classGroup.id,
        date: '2026-10-21',
        kind: 'strike' as const,
        authorId: a.teacher.id,
        ...overrides,
      });
      expect(
        await run((tx) => tx.insert(classEvents).values(event({ kind: 'communication_read' }))),
      ).toMatch(/class_events_communication_check/);
      expect(await run((tx) => tx.insert(classEvents).values(event({ communicationId })))).toMatch(
        /class_events_communication_check/,
      );
      expect(await run((tx) => tx.insert(classEvents).values(event({ fromSlot: 2 })))).toMatch(
        /class_events_slots_check/,
      );
      expect(
        await run((tx) => tx.insert(classEvents).values(event({ classGroupId: b.classGroup.id }))),
      ).toMatch(/foreign key/);
      const valid = event({ kind: 'communication_read', communicationId });
      expect(await run((tx) => tx.insert(classEvents).values(valid))).toBe('no error');
      expect(
        await run((tx) =>
          tx.update(classEvents).set({ date: '2026-10-22' }).where(eq(classEvents.id, valid.id)),
        ),
      ).toMatch(/permission denied/);
    });
  });

  describe('disciplinary measures', () => {
    it('wants days and a first day for a suspension, dates in order, and is never edited', async () => {
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      const measure = (overrides: Partial<typeof disciplinaryMeasures.$inferInsert>) => ({
        id: newId('disciplinaryMeasure'),
        schoolId: a.school.id,
        studentId: a.student.id,
        body: 'class_council' as const,
        kind: 'suspension' as const,
        decidedOn: '2026-10-21',
        startsOn: '2026-10-23',
        days: 2,
        description: 'Motivazione',
        recordedBy: a.teacher.id,
        ...overrides,
      });
      expect(
        await run((tx) => tx.insert(disciplinaryMeasures).values(measure({ days: null }))),
      ).toMatch(/disciplinary_measures_days_check/);
      expect(
        await run((tx) => tx.insert(disciplinaryMeasures).values(measure({ startsOn: null }))),
      ).toMatch(/disciplinary_measures_days_check/);
      expect(
        await run((tx) => tx.insert(disciplinaryMeasures).values(measure({ kind: 'warning' }))),
      ).toMatch(/disciplinary_measures_days_check/);
      expect(
        await run((tx) =>
          tx.insert(disciplinaryMeasures).values(measure({ startsOn: '2026-10-20' })),
        ),
      ).toMatch(/disciplinary_measures_dates_check/);
      expect(
        await run((tx) =>
          tx
            .insert(disciplinaryMeasures)
            .values(measure({ kind: 'warning', days: null, startsOn: null, endsOn: '2026-10-25' })),
        ),
      ).toMatch(/disciplinary_measures_dates_check/);
      const valid = measure({});
      expect(await run((tx) => tx.insert(disciplinaryMeasures).values(valid))).toBe('no error');
      expect(
        await run((tx) =>
          tx
            .update(disciplinaryMeasures)
            .set({ days: 1 })
            .where(eq(disciplinaryMeasures.id, valid.id)),
        ),
      ).toMatch(/permission denied/);
    });
  });

  describe('mandatory hours and PCTO', () => {
    it('keeps a lesson tag once it is written, and checks PCTO hours', async () => {
      const lessonId = newId('lesson');
      await dbs.owner.insert(lessons).values({
        id: lessonId,
        schoolId: a.school.id,
        classGroupId: a.classGroup.id,
        subjectId: a.subject.id,
        date: '2026-10-21',
        slot: 1,
      });
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      const tag = { schoolId: a.school.id, lessonId, tag: 'civic_education' as const };
      expect(await run((tx) => tx.insert(lessonTags).values(tag))).toBe('no error');
      expect(await run((tx) => tx.insert(lessonTags).values(tag))).toMatch(
        /lesson_tags_lesson_id_tag_pk/,
      );
      expect(
        await run((tx) => tx.delete(lessonTags).where(eq(lessonTags.lessonId, lessonId))),
      ).toMatch(/permission denied/);
      const pcto = (overrides: Partial<typeof pctoActivities.$inferInsert>) => ({
        id: newId('pctoActivity'),
        schoolId: a.school.id,
        studentId: a.student.id,
        schoolYearId: a.year.id,
        activity: 'Stage in hotel',
        startsOn: '2026-10-05',
        endsOn: '2026-10-09',
        minutes: 240,
        tutorName: 'Tutor aziendale',
        recordedBy: a.teacher.id,
        ...overrides,
      });
      expect(await run((tx) => tx.insert(pctoActivities).values(pcto({ minutes: 0 })))).toMatch(
        /pcto_activities_minutes_check/,
      );
      expect(
        await run((tx) => tx.insert(pctoActivities).values(pcto({ endsOn: '2026-10-01' }))),
      ).toMatch(/pcto_activities_dates_check/);
      expect(
        await run((tx) => tx.insert(pctoActivities).values(pcto({ studentId: b.student.id }))),
      ).toMatch(/foreign key/);
      const valid = pcto({});
      expect(await run((tx) => tx.insert(pctoActivities).values(valid))).toBe('no error');
      expect(
        await run((tx) =>
          tx.update(pctoActivities).set({ minutes: 600 }).where(eq(pctoActivities.id, valid.id)),
        ),
      ).toMatch(/permission denied/);
    });
  });

  describe('health notes', () => {
    it('are never edited nor deleted, and stay in their school', async () => {
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      const note = {
        id: newId('healthNote'),
        schoolId: a.school.id,
        studentId: a.student.id,
        kind: 'severe_allergy' as const,
        text: 'Allergia grave alle arachidi',
        recordedBy: a.teacher.id,
      };
      expect(
        await run((tx) => tx.insert(studentHealthNotes).values({ ...note, text: '  ' })),
      ).toMatch(/student_health_notes_text_check/);
      expect(
        await run((tx) =>
          tx.insert(studentHealthNotes).values({ ...note, studentId: b.student.id }),
        ),
      ).toMatch(/foreign key/);
      expect(await run((tx) => tx.insert(studentHealthNotes).values(note))).toBe('no error');
      expect(
        await run((tx) =>
          tx
            .update(studentHealthNotes)
            .set({ text: 'altro' })
            .where(eq(studentHealthNotes.id, note.id)),
        ),
      ).toMatch(/permission denied/);
      expect(
        await run((tx) => tx.delete(studentHealthNotes).where(eq(studentHealthNotes.id, note.id))),
      ).toMatch(/permission denied/);
      const hidden = await withTenant(dbs.app.db, b.school.id, (tx) =>
        tx.select().from(studentHealthNotes).where(eq(studentHealthNotes.id, note.id)),
      );
      expect(hidden).toEqual([]);
    });
  });

  describe('meetings', () => {
    it('keeps a slot to its capacity and refuses a double booking', async () => {
      const slotId = newId('meetingSlot');
      const other = { ...a.student, id: newId('student') };
      const third = { ...a.student, id: newId('student') };
      await dbs.owner.insert(students).values([other, third]);
      await withTenant(dbs.app.db, a.school.id, (tx) =>
        tx.insert(meetingSlots).values({
          id: slotId,
          schoolId: a.school.id,
          teacherId: a.teacher.id,
          startsAt: new Date('2026-11-05T10:00:00+01:00'),
          durationMinutes: 10,
          capacity: 2,
        }),
      );
      const book = (studentId: string) =>
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx.insert(meetingBookings).values({
            id: newId('meetingBooking'),
            schoolId: a.school.id,
            slotId,
            studentId,
            guardianId: a.teacher.id,
          }),
        );
      expect(await databaseErrorOf(book(a.student.id))).toBe('no error');
      expect(await databaseErrorOf(book(a.student.id))).toMatch(/meeting_bookings_standing_unique/);
      expect(await databaseErrorOf(book(other.id))).toBe('no error');
      expect(await databaseErrorOf(book(third.id))).toMatch(/meeting slot full/);
    });

    it("refuses a booking of another school's slot", async () => {
      const slotId = newId('meetingSlot');
      await withTenant(dbs.app.db, b.school.id, (tx) =>
        tx.insert(meetingSlots).values({
          id: slotId,
          schoolId: b.school.id,
          teacherId: b.teacher.id,
          startsAt: new Date('2026-11-05T10:00:00+01:00'),
          durationMinutes: 10,
        }),
      );
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.insert(meetingBookings).values({
              id: newId('meetingBooking'),
              schoolId: a.school.id,
              slotId,
              studentId: a.student.id,
              guardianId: a.teacher.id,
            }),
          ),
        ),
      ).toMatch(/foreign key|meeting slot/);
    });
  });

  describe('timetable', () => {
    it('ties an entry to a teaching post of the same class, and ends it only earlier', async () => {
      const teachingId = newId('teaching');
      const otherClass = { ...a.classGroup, id: newId('classGroup'), section: 'C' };
      await dbs.owner.insert(classGroups).values(otherClass);
      await dbs.owner.insert(teachings).values({
        id: teachingId,
        schoolId: a.school.id,
        schoolYearId: a.year.id,
        teacherId: a.teacher.id,
        classGroupId: a.classGroup.id,
        subjectId: a.subject.id,
      });
      const entry = (classGroupId: string) => ({
        id: newId('timetableEntry'),
        schoolId: a.school.id,
        classGroupId,
        teachingId,
        weekday: 1,
        slot: 2,
        validFrom: '2026-09-14',
      });
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.insert(timetableEntries).values(entry(otherClass.id)),
          ),
        ),
      ).toMatch(/timetable_entries_teaching_fk/);
      const valid = entry(a.classGroup.id);
      await withTenant(dbs.app.db, a.school.id, (tx) => tx.insert(timetableEntries).values(valid));
      const end = (validTo: string | null) =>
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx.update(timetableEntries).set({ validTo }).where(eq(timetableEntries.id, valid.id)),
        );
      expect(await databaseErrorOf(end('2026-09-01'))).toMatch(/timetable_entries_dates_check/);
      expect(await databaseErrorOf(end('2027-01-31'))).toBe('no error');
      expect(await databaseErrorOf(end('2027-02-28'))).toMatch(/only end earlier/);
      expect(await databaseErrorOf(end(null))).toMatch(/only end earlier/);
      expect(await databaseErrorOf(end('2026-12-22'))).toBe('no error');
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.update(timetableEntries).set({ slot: 3 }).where(eq(timetableEntries.id, valid.id)),
          ),
        ),
      ).toMatch(/permission denied/);
    });
  });

  describe('scrutini', () => {
    it('freezes a scrutinio once closed', async () => {
      const periodId = newId('period');
      const scrutinyId = newId('scrutiny');
      await dbs.owner.insert(periods).values({
        id: periodId,
        schoolId: a.school.id,
        schoolYearId: a.year.id,
        kind: 'semester',
        ordinal: 1,
        name: 'Primo quadrimestre',
        startsOn: '2026-09-14',
        endsOn: '2027-01-31',
      });
      const row = { schoolId: a.school.id, scrutinyId, studentId: a.student.id };
      await withTenant(dbs.app.db, a.school.id, async (tx) => {
        await tx.insert(scrutinies).values({
          id: scrutinyId,
          schoolId: a.school.id,
          periodId,
          classGroupId: a.classGroup.id,
          isFinal: false,
          openedBy: a.teacher.id,
        });
        await tx
          .insert(scrutinyGrades)
          .values({ ...row, subjectId: a.subject.id, proposedGrade: 6 });
        await tx.insert(scrutinyStudents).values(row);
      });
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      const close = () =>
        run((tx) =>
          tx
            .update(scrutinies)
            .set({ closedAt: new Date(), closedBy: a.teacher.id })
            .where(eq(scrutinies.id, scrutinyId)),
        );
      expect(
        await run((tx) =>
          tx
            .update(scrutinyGrades)
            .set({ proposedGrade: 11 })
            .where(eq(scrutinyGrades.scrutinyId, scrutinyId)),
        ),
      ).toMatch(/scrutiny_grades_grade_check/);
      expect(
        await run((tx) =>
          tx.update(scrutinies).set({ closedAt: new Date() }).where(eq(scrutinies.id, scrutinyId)),
        ),
      ).toMatch(/requires both author and time/);
      expect(await close()).toBe('no error');
      expect(await close()).toMatch(/already closed/);
      expect(
        await run((tx) =>
          tx
            .update(scrutinyGrades)
            .set({ proposedGrade: 7 })
            .where(eq(scrutinyGrades.scrutinyId, scrutinyId)),
        ),
      ).toMatch(/scrutiny closed/);
      expect(
        await run((tx) =>
          tx
            .update(scrutinyStudents)
            .set({ behaviourGrade: 9 })
            .where(eq(scrutinyStudents.scrutinyId, scrutinyId)),
        ),
      ).toMatch(/scrutiny closed/);
      expect(
        await run((tx) =>
          tx
            .update(scrutinyGrades)
            .set({ average: '9' })
            .where(eq(scrutinyGrades.scrutinyId, scrutinyId)),
        ),
        // The recalculation may write the average (SCR-1, 0185): the trigger freezes it once closed.
      ).toMatch(/scrutiny closed/);
      expect(
        await run((tx) =>
          tx.delete(scrutinyGrades).where(eq(scrutinyGrades.scrutinyId, scrutinyId)),
        ),
      ).toMatch(/permission denied/);
    });
  });

  describe('signatures and substitutions', () => {
    /** A teaching post of the seeded teacher in the seeded class, and a lesson of that class. */
    const lessonWithPost = async (school: SeededSchool) => {
      const teachingId = newId('teaching');
      const lessonId = newId('lesson');
      await dbs.owner.insert(teachings).values({
        id: teachingId,
        schoolId: school.school.id,
        schoolYearId: school.year.id,
        teacherId: school.teacher.id,
        classGroupId: school.classGroup.id,
        subjectId: school.subject.id,
      });
      await dbs.owner.insert(lessons).values({
        id: lessonId,
        schoolId: school.school.id,
        classGroupId: school.classGroup.id,
        subjectId: school.subject.id,
        date: '2026-10-21',
        slot: 3,
      });
      return { teachingId, lessonId };
    };

    it('ties a substitute signature to a standing substitution, one per hour', async () => {
      const { teachingId, lessonId } = await lessonWithPost(a);
      const substitution = {
        id: newId('substitution'),
        schoolId: a.school.id,
        classGroupId: a.classGroup.id,
        teachingId,
        date: '2026-10-21',
        slot: 3,
        substituteId: a.teacher.id,
        authorisedBy: a.teacher.id,
      };
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      expect(await run((tx) => tx.insert(substitutions).values(substitution))).toBe('no error');
      expect(
        await run((tx) =>
          tx.insert(substitutions).values({ ...substitution, id: newId('substitution') }),
        ),
      ).toMatch(/substitutions_standing_unique/);
      const sign = (role: 'substitute' | 'curricular', substitutionId: string | null) =>
        run((tx) =>
          tx.insert(lessonSignatures).values({
            schoolId: a.school.id,
            lessonId,
            teacherId: a.teacher.id,
            role,
            substitutionId,
          }),
        );
      expect(await sign('substitute', null)).toMatch(/lesson_signatures_substitution_check/);
      expect(await sign('curricular', substitution.id)).toMatch(
        /lesson_signatures_substitution_check/,
      );
      expect(await sign('substitute', substitution.id)).toBe('no error');
      expect(
        await run((tx) =>
          tx.update(substitutions).set({ slot: 4 }).where(eq(substitutions.id, substitution.id)),
        ),
      ).toMatch(/permission denied/);
      expect(
        await run((tx) => tx.delete(substitutions).where(eq(substitutions.id, substitution.id))),
      ).toMatch(/permission denied/);
    });

    it("refuses a substitution on another class's teaching post", async () => {
      const { teachingId } = await lessonWithPost(a);
      const otherClass = { ...a.classGroup, id: newId('classGroup'), section: 'D' };
      await dbs.owner.insert(classGroups).values(otherClass);
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, a.school.id, (tx) =>
            tx.insert(substitutions).values({
              id: newId('substitution'),
              schoolId: a.school.id,
              classGroupId: otherClass.id,
              teachingId,
              date: '2026-10-21',
              slot: 1,
              substituteId: a.teacher.id,
              authorisedBy: a.teacher.id,
            }),
          ),
        ),
      ).toMatch(/substitutions_teaching_fk/);
    });

    it('keeps homework: no edit, cancelled once', async () => {
      const { lessonId } = await lessonWithPost(a);
      const id = newId('homeworkAssignment');
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      expect(
        await run((tx) =>
          tx.insert(homeworkAssignments).values({
            id,
            schoolId: a.school.id,
            lessonId,
            dueOn: '2026-10-28',
            text: ' ',
            assignedBy: a.teacher.id,
          }),
        ),
      ).toMatch(/homework_assignments_text_check/);
      await run((tx) =>
        tx.insert(homeworkAssignments).values({
          id,
          schoolId: a.school.id,
          lessonId,
          dueOn: '2026-10-28',
          text: 'Esercizi 1-5',
          assignedBy: a.teacher.id,
        }),
      );
      expect(
        await run((tx) =>
          tx
            .update(homeworkAssignments)
            .set({ dueOn: '2026-10-30' })
            .where(eq(homeworkAssignments.id, id)),
        ),
      ).toMatch(/permission denied/);
      const cancel = () =>
        run((tx) =>
          tx
            .update(homeworkAssignments)
            .set({
              cancelledAt: new Date(),
              cancelledBy: a.teacher.id,
              cancellationReason: 'rinvio',
            })
            .where(eq(homeworkAssignments.id, id)),
        );
      expect(await cancel()).toBe('no error');
      expect(await cancel()).toMatch(/already cancelled/);
    });
  });

  describe('PEI and PDP', () => {
    it('adds versions and never rewrites one', async () => {
      const plan = {
        id: newId('studentPlan'),
        schoolId: a.school.id,
        studentId: a.student.id,
        schoolYearId: a.year.id,
        kind: 'pdp' as const,
        version: 1,
        sections: { dati_generali: { text: 'Bozza' } },
        authorId: a.teacher.id,
      };
      const run = (work: Parameters<typeof withTenant>[2]) =>
        databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
      expect(await run((tx) => tx.insert(studentPlans).values(plan))).toBe('no error');
      const [stored] = await withTenant(dbs.app.db, a.school.id, (tx) =>
        tx.select().from(studentPlans).where(eq(studentPlans.id, plan.id)),
      );
      // Versions written before structured measures existed read as an empty list.
      expect(stored?.measures).toEqual([]);
      expect(
        await run((tx) =>
          tx
            .insert(studentPlans)
            .values({ ...plan, id: newId('studentPlan'), version: 9, measures: { kind: 'x' } }),
        ),
      ).toMatch(/student_plans_measures_check/);
      expect(
        await run((tx) => tx.insert(studentPlans).values({ ...plan, id: newId('studentPlan') })),
      ).toMatch(/student_plans_version_unique/);
      expect(
        await run((tx) =>
          tx.update(studentPlans).set({ sections: {} }).where(eq(studentPlans.id, plan.id)),
        ),
      ).toMatch(/permission denied/);
      expect(
        await run((tx) => tx.delete(studentPlans).where(eq(studentPlans.id, plan.id))),
      ).toMatch(/permission denied/);
      expect(
        await databaseErrorOf(
          withTenant(dbs.app.db, b.school.id, (tx) =>
            tx.select().from(studentPlans).where(eq(studentPlans.id, plan.id)),
          ).then((rows) => (rows.length === 0 ? Promise.reject(new Error('hidden')) : rows)),
        ),
      ).toBe('hidden');
    });
  });

  describe('school levels of the classes (ORD-2)', () => {
    const classOf = (overrides: Partial<typeof classGroups.$inferInsert>) =>
      withTenant(dbs.app.db, a.school.id, (tx) =>
        tx.insert(classGroups).values({
          id: newId('classGroup'),
          schoolId: a.school.id,
          schoolYearId: a.year.id,
          level: 1,
          section: 'Z',
          ...overrides,
        }),
      );

    it('makes the classes of before ORD-2 classes of the superiori', async () => {
      const [row] = await dbs.owner
        .select({ schoolLevel: classGroups.schoolLevel })
        .from(classGroups)
        .where(eq(classGroups.id, a.classGroup.id));
      expect(row?.schoolLevel).toBe('secondaria_secondo_grado');
    });

    it('lets a «1 A» of the primaria and one of the media live in the same year', async () => {
      await classOf({ schoolLevel: 'primaria', level: 1, section: 'A' });
      await classOf({ schoolLevel: 'secondaria_primo_grado', level: 1, section: 'A' });
      expect(
        await databaseErrorOf(classOf({ schoolLevel: 'primaria', level: 1, section: 'A' })),
      ).toMatch(/class_groups_name_unique/);
    });

    it('wants no year of course for the infanzia, and one for every other level', async () => {
      await classOf({ schoolLevel: 'infanzia', level: null, section: 'Girasoli' });
      expect(
        await databaseErrorOf(
          classOf({ schoolLevel: 'infanzia', level: null, section: 'Girasoli' }),
        ),
      ).toMatch(/class_groups_name_unique/);
      expect(
        await databaseErrorOf(classOf({ schoolLevel: 'infanzia', level: 1, section: 'Y' })),
      ).toMatch(/class_groups_level_check/);
      expect(
        await databaseErrorOf(classOf({ schoolLevel: 'primaria', level: null, section: 'Y' })),
      ).toMatch(/class_groups_level_check/);
    });

    it('keeps the year of course within the range of the level', async () => {
      expect(
        await databaseErrorOf(classOf({ schoolLevel: 'secondaria_primo_grado', level: 4 })),
      ).toMatch(/class_groups_level_check/);
      expect(
        await databaseErrorOf(classOf({ schoolLevel: 'secondaria_secondo_grado', level: 6 })),
      ).toMatch(/class_groups_level_check/);
      expect(
        await databaseErrorOf(classOf({ schoolLevel: 'cpia_primo_livello', level: 3 })),
      ).toMatch(/class_groups_level_check/);
      await classOf({ schoolLevel: 'adulti_secondo_livello', level: 3, section: 'X' });
    });
  });
});

function gradeOf(school: SeededSchool, overrides: Partial<typeof grades.$inferInsert> = {}) {
  return {
    id: newId('grade'),
    schoolId: school.school.id,
    studentId: school.student.id,
    subjectId: school.subject.id,
    teacherId: school.teacher.id,
    date: '2026-10-19',
    kind: 'oral' as const,
    written: '6+',
    value: '6.25',
    ...overrides,
  };
}

function assessmentOf(
  school: SeededSchool,
  overrides: Partial<typeof assessments.$inferInsert> = {},
) {
  return {
    id: newId('assessment'),
    schoolId: school.school.id,
    classGroupId: school.classGroup.id,
    subjectId: school.subject.id,
    teacherId: school.teacher.id,
    date: '2026-10-22',
    kind: 'written' as const,
    ...overrides,
  };
}
