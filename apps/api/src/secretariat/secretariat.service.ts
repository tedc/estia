import { Injectable } from '@nestjs/common';
import type {
  ChangeClass,
  CreatedResponse,
  EnrollmentHistory,
  ImportPreview,
  ImportRequest,
  ImportResult,
  RolloverPlanResponse,
  RolloverRequest,
  RolloverResult,
} from '@registro/contracts';
import {
  classGroups,
  deferredOutcomes,
  enrollments,
  guardianships,
  memberships,
  notificationOutbox,
  schoolYears,
  scrutinies,
  scrutinyStudents,
  students,
  type TenantTransaction,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import {
  addDays,
  checkEnrollmentEnd,
  classLabel,
  csvRecords,
  type ImportKind,
  LEGACY_SCHOOL_LEVEL,
  missingColumns,
  newId,
  type RolloverStudent,
  readGuardianRow,
  readStudentRow,
  readTeacherRow,
  rolloverPlan,
  teachingSource,
  toCsv,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { ADMIN_ROLES, relationToStudent, requireAnyRole, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { invitationFor } from '../invitations/invitations';
import { PeopleService } from '../people/people.service';
import type { SchoolContext } from '../school-context/school-context';

const className = classLabel;

/**
 * The secretariat: enrollments that end with a reason and a class change that keeps the history,
 * the passage to the next school year from the outcomes, CSV imports with a preview, exports.
 */
@Injectable()
export class SecretariatService {
  constructor(
    private readonly actions: SchoolActions,
    private readonly people: PeopleService,
  ) {}

  /** A class change in the same year: the old enrollment ends the day before, a new one starts. */
  changeClass(ctx: SchoolContext, id: string, input: ChangeClass): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const next = newId('enrollment');
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ e: enrollments, cls: classGroups })
        .from(enrollments)
        .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
        .where(eq(enrollments.id, id));
      if (!row) throw notFound('enrollment_not_found', 'Iscrizione inesistente.');
      const [target] = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.id, input.classGroupId));
      if (!target || target.schoolYearId !== row.cls.schoolYearId || target.id === row.cls.id)
        throw badRequest(
          'class_not_in_year',
          'La nuova classe è un’altra classe dello stesso anno.',
        );
      const end = addDays(input.from, -1);
      const check = checkEnrollmentEnd({
        startsOn: row.e.startsOn,
        endsOn: row.e.endsOn,
        newEnd: end,
        reason: 'class_change',
        destination: null,
      });
      if (!check.ok) throw badRequest(check.reason, 'L’iscrizione non può finire in quella data.');
      await tx
        .update(enrollments)
        .set({ endsOn: end, endReason: 'class_change', destination: className(target) })
        .where(eq(enrollments.id, id));
      await tx.insert(enrollments).values({
        id: next,
        schoolId: ctx.schoolId,
        studentId: row.e.studentId,
        classGroupId: target.id,
        startsOn: input.from,
      });
      return {
        result: { id: next },
        record: {
          action: 'enrollment.class_change',
          targetId: next,
          details: { from: row.cls.id, to: target.id, on: input.from },
        },
      };
    });
  }

  history(ctx: SchoolContext, studentId: string): Promise<EnrollmentHistory> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select({ e: enrollments, cls: classGroups, year: schoolYears })
        .from(enrollments)
        .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
        .innerJoin(schoolYears, eq(schoolYears.id, classGroups.schoolYearId))
        .where(eq(enrollments.studentId, studentId))
        .orderBy(asc(enrollments.startsOn));
      return rows.map(({ e, cls, year }) => ({
        id: e.id,
        classGroupId: cls.id,
        className: className(cls),
        schoolYearLabel: year.label,
        startsOn: e.startsOn,
        endsOn: e.endsOn,
        endReason: e.endReason,
        destination: e.destination,
      }));
    });
  }

  rolloverPreview(
    ctx: SchoolContext,
    yearId: string,
    input: RolloverRequest,
  ): Promise<RolloverPlanResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => (await this.plan(tx, yearId, input)).response);
  }

  /** The passage to the next year, refused while some student has no outcome. */
  rollover(ctx: SchoolContext, yearId: string, input: RolloverRequest): Promise<RolloverResult> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const { response, plan, year, open, copies } = await this.plan(tx, yearId, input);
      if (response.pending.length > 0)
        throw unprocessable('pending_outcomes', 'Alcuni studenti non hanno ancora l’esito finale.');
      const nextYearId = newId('schoolYear');
      await tx.insert(schoolYears).values({
        id: nextYearId,
        schoolId: ctx.schoolId,
        label: input.label,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
      });
      const created = new Map<string, string>();
      for (const c of plan.classes) {
        const id = newId('classGroup');
        created.set(`${c.level}|${c.section}`, id);
        await tx.insert(classGroups).values({
          id,
          schoolId: ctx.schoolId,
          schoolYearId: nextYearId,
          level: c.level,
          section: c.section,
          courseId: c.courseId,
          campusId: c.campusId,
        });
      }
      const leaving = new Set([...plan.moves.map((m) => m.studentId), ...plan.graduating]);
      for (const e of open.filter((o) => leaving.has(o.studentId)))
        await tx
          .update(enrollments)
          .set({ endsOn: year.endsOn, endReason: 'year_end' })
          .where(eq(enrollments.id, e.id));
      if (plan.moves.length)
        await tx.insert(enrollments).values(
          plan.moves.map((m) => ({
            id: newId('enrollment'),
            schoolId: ctx.schoolId,
            studentId: m.studentId,
            classGroupId: created.get(`${m.level}|${m.section}`) as string,
            startsOn: input.startsOn,
          })),
        );
      let copiedPosts = 0;
      let copiedEntries = 0;
      for (const c of copies) {
        const classGroupId = created.get(`${c.to.level}|${c.to.section}`) as string;
        for (const post of c.posts) {
          const teachingId = newId('teaching');
          await tx.insert(teachings).values({
            id: teachingId,
            schoolId: ctx.schoolId,
            schoolYearId: nextYearId,
            teacherId: post.teacherId,
            classGroupId,
            subjectId: post.subjectId,
            kind: post.kind,
          });
          copiedPosts++;
          const own = c.entries.filter((e) => e.teachingId === post.id);
          if (own.length)
            await tx.insert(timetableEntries).values(
              own.map((e) => ({
                id: newId('timetableEntry'),
                schoolId: ctx.schoolId,
                classGroupId,
                teachingId,
                weekday: e.weekday,
                slot: e.slot,
                durationMinutes: e.durationMinutes,
                validFrom: input.startsOn,
                validTo: null,
              })),
            );
          copiedEntries += own.length;
        }
      }
      return {
        result: {
          schoolYearId: nextYearId,
          classes: plan.classes.length,
          enrollments: plan.moves.length,
          teachings: copiedPosts,
          timetableEntries: copiedEntries,
        },
        record: {
          action: 'school_year.rollover',
          targetId: nextYearId,
          details: {
            from: yearId,
            classes: plan.classes.length,
            moves: plan.moves.length,
            graduating: plan.graduating.length,
            teachings: copiedPosts,
            timetableEntries: copiedEntries,
          },
        },
      };
    });
  }

  preview(ctx: SchoolContext, input: ImportRequest): Promise<ImportPreview> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, (tx) => this.check(tx, input));
  }

  /** All or nothing: with a single wrong row nothing is imported, and the preview says why. */
  async import(ctx: SchoolContext, input: ImportRequest): Promise<ImportResult> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const preview = await this.actions.read(ctx, (tx) => this.check(tx, input));
    if (preview.missingColumns.length || preview.errors.length)
      throw unprocessable('import_has_errors', 'Ci sono righe con errori: correggile e riprova.');
    const { records } = csvRecords(input.csv);
    if (input.kind === 'students') return this.importStudents(ctx, input, records);
    // First the people (accounts are found or created on the auth connection, and an account
    // without a role sees nothing), then every role and link in one transaction: a row that
    // fails leaves the school as it was.
    const rows: {
      userId: string;
      created: boolean;
      displayName: string;
      studentTaxCode: string | null;
      relationship: (typeof guardianships.$inferInsert)['relationship'] | null;
    }[] = [];
    for (const r of records) {
      if (input.kind === 'teachers') {
        const row = readTeacherRow(r);
        if (!row.ok) continue;
        const { userId, created } = await this.people.prepareMemberAccount(ctx, {
          ...row.value,
          role: 'teacher',
        });
        rows.push({
          userId,
          created,
          displayName: row.value.displayName,
          studentTaxCode: null,
          relationship: null,
        });
      } else {
        const row = readGuardianRow(r);
        if (!row.ok) continue;
        const { userId, created } = await this.people.prepareMemberAccount(ctx, {
          email: row.value.email,
          displayName: row.value.displayName,
          role: 'guardian',
        });
        rows.push({
          userId,
          created,
          displayName: row.value.displayName,
          studentTaxCode: row.value.studentTaxCode,
          relationship: row.value.relationship,
        });
      }
    }
    const role = input.kind === 'teachers' ? 'teacher' : 'guardian';
    // A teacher imported without a password is invited to choose one (families use SPID or CIE).
    const toInvite = new Set<string>();
    if (input.kind === 'teachers')
      for (const row of rows)
        if (!(await this.people.hasPassword(row.userId))) toInvite.add(row.userId);
    return this.actions.write(ctx, async (tx) => {
      let created = 0;
      let skipped = 0;
      const createdIds: string[] = [];
      for (const row of rows) {
        const [member] = await tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(and(eq(memberships.userId, row.userId), eq(memberships.role, role)))
          .limit(1);
        if (!member) {
          const membershipId = newId('membership');
          // An account that existed elsewhere is invited (SEC-8); the name is this school's.
          const invitedAt = await invitationFor(tx, row.userId, row.created);
          await tx.insert(memberships).values({
            id: membershipId,
            schoolId: ctx.schoolId,
            userId: row.userId,
            role,
            displayName: row.displayName,
            invitedAt,
          });
          createdIds.push(membershipId);
          if (input.kind === 'teachers') created++;
          // No mail of this school reaches a person before they accept its invitation (SEC-8).
          if (toInvite.has(row.userId) && invitedAt === null)
            await tx.insert(notificationOutbox).values({
              id: newId('notification'),
              schoolId: ctx.schoolId,
              userId: row.userId,
              kind: 'invitation',
              channel: 'email',
              targetId: row.userId,
              mode: 'immediate',
            });
        } else if (input.kind === 'teachers') skipped++;
        if (input.kind === 'teachers') continue;
        const [student] = await tx
          .select({ id: students.id })
          .from(students)
          .where(eq(students.taxCode, row.studentTaxCode as string));
        if (!student)
          throw unprocessable(
            'import_has_errors',
            'Uno studente dell’importazione non esiste più: nessuna riga è stata importata.',
          );
        const [existing] = await tx
          .select({ id: guardianships.id })
          .from(guardianships)
          .where(
            and(eq(guardianships.studentId, student.id), eq(guardianships.userId, row.userId)),
          );
        if (existing) {
          skipped++;
          continue;
        }
        const id = newId('guardianship');
        await tx.insert(guardianships).values({
          id,
          schoolId: ctx.schoolId,
          studentId: student.id,
          userId: row.userId,
          relationship: row.relationship ?? 'other',
        });
        createdIds.push(id);
        created++;
      }
      return {
        result: { kind: input.kind, created, skipped },
        record: {
          action: 'import.run',
          targetId: null,
          details: { kind: input.kind, created, skipped, ids: createdIds },
        },
      };
    });
  }

  /** The students of a year with their class, as CSV for a spreadsheet. */
  exportStudents(ctx: SchoolContext, schoolYearId: string): Promise<string> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const rows = await tx
        .select({ s: students, cls: classGroups, e: enrollments })
        .from(enrollments)
        .innerJoin(students, eq(students.id, enrollments.studentId))
        .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
        .where(eq(classGroups.schoolYearId, schoolYearId))
        .orderBy(
          asc(classGroups.level),
          asc(classGroups.section),
          asc(students.familyName),
          asc(students.givenName),
        );
      const csv = toCsv([
        ['classe', 'cognome', 'nome', 'data_nascita', 'codice_fiscale', 'dal', 'al', 'motivo_fine'],
        ...rows.map(({ s, cls, e }) => [
          `${cls.level}${cls.section}`,
          s.familyName,
          s.givenName,
          s.birthDate,
          s.taxCode,
          e.startsOn,
          e.endsOn,
          e.endReason,
        ]),
      ]);
      return {
        result: csv,
        record: {
          action: 'export.students',
          targetId: schoolYearId,
          details: { rows: rows.length },
        },
      };
    });
  }

  private async importStudents(
    ctx: SchoolContext,
    input: ImportRequest,
    records: Record<string, string>[],
  ) {
    return this.actions.write(ctx, async (tx) => {
      const classes = input.schoolYearId
        ? await tx
            .select()
            .from(classGroups)
            .where(eq(classGroups.schoolYearId, input.schoolYearId))
        : [];
      const [year] = input.schoolYearId
        ? await tx.select().from(schoolYears).where(eq(schoolYears.id, input.schoolYearId))
        : [];
      let created = 0;
      let skipped = 0;
      for (const r of records) {
        const row = readStudentRow(r);
        if (!row.ok) continue;
        if (row.value.taxCode) {
          const [existing] = await tx
            .select()
            .from(students)
            .where(eq(students.taxCode, row.value.taxCode));
          if (existing) {
            skipped++;
            continue;
          }
        }
        const id = newId('student');
        await tx.insert(students).values({
          id,
          schoolId: ctx.schoolId,
          givenName: row.value.givenName,
          familyName: row.value.familyName,
          birthDate: row.value.birthDate,
          taxCode: row.value.taxCode,
        });
        const target = row.value.class;
        const cls = target
          ? classes.find((c) => c.level === target.level && c.section === target.section)
          : undefined;
        if (cls)
          await tx.insert(enrollments).values({
            id: newId('enrollment'),
            schoolId: ctx.schoolId,
            studentId: id,
            classGroupId: cls.id,
            startsOn: input.enrolledFrom ?? year?.startsOn ?? todayInItaly(),
          });
        created++;
      }
      return {
        result: { kind: 'students' as const, created, skipped },
        record: { action: 'import.students', targetId: null, details: { created, skipped } },
      };
    });
  }

  private async check(tx: TenantTransaction, input: ImportRequest): Promise<ImportPreview> {
    const { header, records } = csvRecords(input.csv);
    const missing = missingColumns(input.kind as ImportKind, header);
    const errors: ImportPreview['errors'] = [];
    const classes = input.schoolYearId
      ? await tx.select().from(classGroups).where(eq(classGroups.schoolYearId, input.schoolYearId))
      : [];
    const seen = new Set<string>();
    for (const [i, r] of records.entries()) {
      const line = i + 2;
      const messages: string[] = [];
      if (input.kind === 'students') {
        const row = readStudentRow(r);
        if (!row.ok) messages.push(...row.errors);
        else {
          const target = row.value.class;
          if (
            target &&
            !classes.some((c) => c.level === target.level && c.section === target.section)
          )
            messages.push(
              input.schoolYearId
                ? 'classe inesistente in quell’anno'
                : 'indica l’anno scolastico per la classe',
            );
          if (row.value.taxCode && seen.has(row.value.taxCode))
            messages.push('codice fiscale ripetuto nel file');
          if (row.value.taxCode) seen.add(row.value.taxCode);
        }
      } else if (input.kind === 'guardians') {
        const row = readGuardianRow(r);
        if (!row.ok) messages.push(...row.errors);
        else {
          const [student] = await tx
            .select({ id: students.id })
            .from(students)
            .where(eq(students.taxCode, row.value.studentTaxCode));
          if (!student) messages.push('nessuno studente con quel codice fiscale');
        }
      } else {
        const row = readTeacherRow(r);
        if (!row.ok) messages.push(...row.errors);
        else if (seen.has(row.value.email)) messages.push('email ripetuta nel file');
        else seen.add(row.value.email);
      }
      if (messages.length) errors.push({ line, messages });
    }
    return {
      kind: input.kind,
      missingColumns: missing,
      rows: records.length,
      valid: records.length - errors.length,
      errors,
    };
  }

  private async plan(tx: TenantTransaction, yearId: string, input: RolloverRequest) {
    const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, yearId));
    if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
    if (input.startsOn <= year.endsOn)
      throw badRequest(
        'next_year_overlaps',
        'Il nuovo anno inizia dopo la fine di quello attuale.',
      );
    const rows = await tx.select().from(classGroups).where(eq(classGroups.schoolYearId, yearId));
    // The passage knows only the superiori so far: 5ª → diplomato, the same school level next
    // year. The other school levels and the continuity between them come with ORD-7.
    if (rows.some((c) => c.schoolLevel !== LEGACY_SCHOOL_LEVEL || c.level === null))
      throw unprocessable(
        'rollover_school_level_unsupported',
        'Il passaggio al nuovo anno per ordini diversi dalla secondaria di secondo grado non è ancora disponibile.',
      );
    const classes = rows.map((c) => ({ ...c, level: c.level as number }));
    const classIds = classes.map((c) => c.id);
    // Once: a year whose enrollments were closed for the passage has passed already, whatever the
    // label of the year it went to.
    const [passed] = classIds.length
      ? await tx
          .select({ id: enrollments.id })
          .from(enrollments)
          .where(
            and(inArray(enrollments.classGroupId, classIds), eq(enrollments.endReason, 'year_end')),
          )
          .limit(1)
      : [];
    if (passed)
      throw unprocessable('already_rolled_over', 'Il passaggio al nuovo anno è già stato fatto.');
    const open = classIds.length
      ? await tx
          .select()
          .from(enrollments)
          .where(
            and(
              inArray(enrollments.classGroupId, classIds),
              // Still enrolled at the end of the year: not withdrawn or transferred on its last day.
              or(
                isNull(enrollments.endsOn),
                and(gte(enrollments.endsOn, year.endsOn), isNull(enrollments.endReason)),
              ),
            ),
          )
      : [];
    const finals = classIds.length
      ? await tx
          .select({ scrutiny: scrutinies, s: scrutinyStudents })
          .from(scrutinies)
          .innerJoin(scrutinyStudents, eq(scrutinyStudents.scrutinyId, scrutinies.id))
          .where(
            and(
              inArray(scrutinies.classGroupId, classIds),
              eq(scrutinies.isFinal, true),
              isNotNull(scrutinies.closedAt),
            ),
          )
      : [];
    const deferred = finals.length
      ? await tx
          .select()
          .from(deferredOutcomes)
          .where(
            and(
              inArray(deferredOutcomes.scrutinyId, [...new Set(finals.map((f) => f.scrutiny.id))]),
              isNull(deferredOutcomes.cancelledAt),
            ),
          )
      : [];
    const outcomeOf = (studentId: string, classGroupId: string): RolloverStudent['outcome'] => {
      const final = finals.find(
        (f) => f.s.studentId === studentId && f.scrutiny.classGroupId === classGroupId,
      );
      if (!final) return null;
      if (final.s.outcome === 'suspended_judgement') {
        const d = deferred.find(
          (x) => x.studentId === studentId && x.scrutinyId === final.scrutiny.id,
        );
        return d
          ? d.outcome === 'admitted'
            ? 'admitted_in_september'
            : 'not_admitted_in_september'
          : 'suspended_judgement';
      }
      return final.s.outcome;
    };
    const plan = rolloverPlan(
      classes,
      open.map((e) => ({
        studentId: e.studentId,
        classGroupId: e.classGroupId,
        outcome: outcomeOf(e.studentId, e.classGroupId),
      })),
    );
    const people = open.length
      ? await tx
          .select()
          .from(students)
          .where(
            inArray(
              students.id,
              open.map((e) => e.studentId),
            ),
          )
      : [];
    const name = (id: string) => {
      const s = people.find((p) => p.id === id);
      return s ? `${s.familyName} ${s.givenName}` : id;
    };
    const from = (studentId: string) => {
      const e = open.find((o) => o.studentId === studentId);
      const c = classes.find((x) => x.id === e?.classGroupId);
      return c ? className(c) : '';
    };
    const response: RolloverPlanResponse = {
      label: input.label,
      classes: plan.classes.map((c) => ({ level: c.level, section: c.section })),
      moves: plan.moves.map((m) => ({
        studentId: m.studentId,
        studentName: name(m.studentId),
        fromClass: from(m.studentId),
        toClass: className(m),
        repeats: m.repeats,
      })),
      graduating: plan.graduating.map((id) => ({ studentId: id, studentName: name(id) })),
      copies: [],
      pending: plan.pending.map((id) => ({
        studentId: id,
        studentName: name(id),
        fromClass: from(id),
      })),
    };
    const copies: {
      to: { level: number; section: string };
      from: (typeof classes)[number];
      posts: (typeof teachings.$inferSelect)[];
      entries: (typeof timetableEntries.$inferSelect)[];
    }[] = [];
    if (input.copyTeachings) {
      const posts = classIds.length
        ? (
            await tx
              .select()
              .from(teachings)
              .where(and(inArray(teachings.classGroupId, classIds), isNull(teachings.studyGroupId)))
          ).filter((t) => t.endsOn === null || t.endsOn >= year.endsOn)
        : [];
      const entries =
        input.copyTimetable && posts.length
          ? (
              await tx
                .select()
                .from(timetableEntries)
                .where(
                  inArray(
                    timetableEntries.teachingId,
                    posts.map((p) => p.id),
                  ),
                )
            ).filter((e) => e.validTo === null || e.validTo >= year.endsOn)
          : [];
      for (const c of plan.classes) {
        const from = teachingSource(c, classes);
        if (!from) continue;
        const own = posts.filter((p) => p.classGroupId === from.id);
        copies.push({
          to: c,
          from,
          posts: own,
          entries: entries.filter((e) => own.some((p) => p.id === e.teachingId)),
        });
      }
    }
    response.copies = copies.map((c) => ({
      toClass: className(c.to),
      fromClass: className(c.from),
      teachings: c.posts.length,
      timetableEntries: c.entries.length,
    }));
    return { response, plan, year, open, copies };
  }
}
