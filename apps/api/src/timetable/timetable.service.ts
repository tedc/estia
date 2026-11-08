import { Injectable } from '@nestjs/common';
import type {
  ClassTimetable,
  CreatedResponse,
  CreateSlotTime,
  CreateTimetableEntry,
  EndTimetableEntry,
  MyTimetable,
  SlotTime,
  TimetableImport,
  TimetableImportPreview,
  TimetableImportResult,
} from '@registro/contracts';
import {
  classGroups,
  memberships,
  resources,
  schoolYears,
  slotTimes,
  subjects,
  type TenantTransaction,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import {
  csvRecords,
  formatClock,
  isValidOn,
  newId,
  parseClock,
  parseTimetableRow,
  rangesOverlap,
  TIMETABLE_COLUMNS,
  type TimetableRow,
  timetableClashes,
  weeklyMinutes,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  requireAnyRole,
  requireClassReadAccess,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { annualMinutesOf } from '../students/validity';

/** The weekly timetable: managed by the administration, read by the class and its families. */
@Injectable()
export class TimetableService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateTimetableEntry): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('timetableEntry');
    return this.actions.write(ctx, async (tx) => {
      const [post] = await tx
        .select({ teaching: teachings, year: schoolYears })
        .from(teachings)
        .innerJoin(schoolYears, eq(schoolYears.id, teachings.schoolYearId))
        .where(eq(teachings.id, input.teachingId));
      if (!post) throw notFound('teaching_not_found', 'Cattedra inesistente.');
      const range = { validFrom: input.validFrom, validTo: input.validTo ?? null };
      if (
        range.validFrom < post.year.startsOn ||
        (range.validTo ?? post.year.endsOn) > post.year.endsOn
      )
        throw badRequest('outside_school_year', 'L’orario deve stare dentro l’anno scolastico.');

      // The same teacher cannot be in two places in the same hour.
      const sameHour = await tx
        .select({ entry: timetableEntries })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .where(
          and(
            eq(teachings.teacherId, post.teaching.teacherId),
            eq(timetableEntries.weekday, input.weekday),
            eq(timetableEntries.slot, input.slot),
          ),
        );
      const clash = sameHour.find((r) => rangesOverlap(r.entry, range));
      if (clash) {
        throw unprocessable(
          clash.entry.teachingId === input.teachingId
            ? 'timetable_entry_exists'
            : 'teacher_double_booked',
          clash.entry.teachingId === input.teachingId
            ? 'Questa cattedra ha già quell’ora nell’orario.'
            : 'Il docente ha già un’altra classe in quell’ora.',
        );
      }
      if (input.resourceId) await this.checkResourceHour(tx, input, range);
      await tx.insert(timetableEntries).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId: post.teaching.classGroupId,
        teachingId: input.teachingId,
        weekday: input.weekday,
        slot: input.slot,
        durationMinutes: input.durationMinutes,
        resourceId: input.resourceId ?? null,
        ...range,
      });
      return {
        result: { id },
        record: {
          action: 'timetable.create',
          targetId: id,
          details: {
            classGroupId: post.teaching.classGroupId,
            weekday: input.weekday,
            slot: input.slot,
            ...(input.resourceId ? { resourceId: input.resourceId } : {}),
          },
        },
      };
    });
  }

  /** A room or laboratory of the school, free in that hour of the timetable. */
  private async checkResourceHour(
    tx: TenantTransaction,
    input: CreateTimetableEntry,
    range: { validFrom: string; validTo: string | null },
  ): Promise<void> {
    const resourceId = input.resourceId as string;
    const [resource] = await tx.select().from(resources).where(eq(resources.id, resourceId));
    if (!resource) throw notFound('resource_not_found', 'Risorsa inesistente.');
    if (resource.cancelledAt)
      throw unprocessable('resource_retired', 'La risorsa non è più in uso.');
    const sameHour = await tx
      .select()
      .from(timetableEntries)
      .where(
        and(
          eq(timetableEntries.resourceId, resourceId),
          eq(timetableEntries.weekday, input.weekday),
          eq(timetableEntries.slot, input.slot),
        ),
      );
    // Co-teaching (two posts of the same class in the same hour) shares the room.
    const clash = sameHour.find(
      (e) => rangesOverlap(e, range) && e.teachingId !== input.teachingId,
    );
    if (clash) {
      const [post] = await tx
        .select({ classGroupId: teachings.classGroupId })
        .from(teachings)
        .where(eq(teachings.id, input.teachingId));
      if (post?.classGroupId !== clash.classGroupId)
        throw unprocessable(
          'resource_double_booked',
          'In quell’ora la risorsa è già usata da un’altra classe.',
        );
    }
  }

  /** Ends an entry (only earlier, never later: the database refuses rewriting the past). */
  end(ctx: SchoolContext, entryId: string, input: EndTimetableEntry): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [entry] = await tx
        .select()
        .from(timetableEntries)
        .where(eq(timetableEntries.id, entryId));
      if (!entry) throw notFound('timetable_entry_not_found', 'Ora dell’orario inesistente.');
      if (input.validTo < entry.validFrom)
        throw badRequest('invalid_range', 'La fine non può precedere l’inizio.');
      await tx
        .update(timetableEntries)
        .set({ validTo: input.validTo })
        .where(eq(timetableEntries.id, entryId));
      return {
        result: { id: entryId },
        record: { action: 'timetable.end', targetId: entryId, details: input },
      };
    });
  }

  /** A slot of the bell schedule; the same slot cannot have two times on the same day. */
  createSlotTime(ctx: SchoolContext, input: CreateSlotTime): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('slotTime');
    return this.actions.write(ctx, async (tx) => {
      const range = { validFrom: input.validFrom, validTo: input.validTo ?? null };
      const same = await tx.select().from(slotTimes).where(eq(slotTimes.slot, input.slot));
      const campusId = input.campusId ?? null;
      if (same.some((r) => r.campusId === campusId && rangesOverlap(r, range)))
        throw unprocessable('slot_time_exists', 'Quell’ora ha già un orario in quelle date.');
      await tx.insert(slotTimes).values({
        id,
        schoolId: ctx.schoolId,
        slot: input.slot,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        campusId,
        ...range,
      });
      return {
        result: { id },
        record: { action: 'slot_time.create', targetId: id, details: { slot: input.slot } },
      };
    });
  }

  endSlotTime(ctx: SchoolContext, id: string, input: EndTimetableEntry): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(slotTimes).where(eq(slotTimes.id, id));
      if (!row) throw notFound('slot_time_not_found', 'Orario dell’ora inesistente.');
      if (input.validTo < row.validFrom)
        throw badRequest('invalid_range', 'La fine non può precedere l’inizio.');
      await tx.update(slotTimes).set({ validTo: input.validTo }).where(eq(slotTimes.id, id));
      return {
        result: { id },
        record: { action: 'slot_time.end', targetId: id, details: input },
      };
    });
  }

  /** The bell schedule valid on `on`: every member of the school may read it. */
  slotTimesOn(ctx: SchoolContext, on: string, campusId?: string): Promise<SlotTime[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = (await tx.select().from(slotTimes).orderBy(asc(slotTimes.slot))).filter((r) =>
        isValidOn(r, on),
      );
      // A plesso's own times replace the school's, slot by slot.
      const own = new Set(
        rows.filter((r) => campusId && r.campusId === campusId).map((r) => r.slot),
      );
      return rows
        .filter((r) =>
          campusId
            ? r.campusId === campusId || (r.campusId === null && !own.has(r.slot))
            : r.campusId === null,
        )
        .map((r) => ({
          id: r.id,
          slot: r.slot,
          startsAt: formatClock(parseClock(r.startsAt) as number),
          endsAt: formatClock(parseClock(r.endsAt) as number),
          validFrom: r.validFrom,
          validTo: r.validTo,
          campusId: r.campusId,
        }));
    });
  }

  /** The teacher's own entries in every class, valid on `on`: one call instead of one per class. */
  myTimetable(ctx: SchoolContext, on: string): Promise<MyTimetable> {
    return this.actions.read(ctx, async (tx) => {
      requireAnyRole(ctx, ['teacher', 'class_coordinator']);
      const rows = await tx
        .select({
          entry: timetableEntries,
          subjectId: subjects.id,
          subjectName: subjects.name,
          teacherName: users.displayName,
          level: classGroups.level,
          section: classGroups.section,
        })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
        .innerJoin(users, eq(users.id, teachings.teacherId))
        .innerJoin(classGroups, eq(classGroups.id, timetableEntries.classGroupId))
        .where(eq(teachings.teacherId, ctx.userId))
        .orderBy(asc(timetableEntries.weekday), asc(timetableEntries.slot));
      const valid = rows.filter((r) => isValidOn(r.entry, on));
      return {
        on,
        entries: valid.map((r) => ({
          id: r.entry.id,
          classGroupId: r.entry.classGroupId,
          className: `${r.level}ª ${r.section}`,
          teachingId: r.entry.teachingId,
          subjectId: r.subjectId,
          subjectName: r.subjectName,
          teacherId: ctx.userId,
          teacherName: r.teacherName,
          weekday: r.entry.weekday,
          slot: r.entry.slot,
          durationMinutes: r.entry.durationMinutes,
          validFrom: r.entry.validFrom,
          validTo: r.entry.validTo,
          resourceId: r.entry.resourceId,
        })),
        weeklyMinutes: weeklyMinutes(valid.map((r) => r.entry)),
      };
    });
  }

  classTimetable(ctx: SchoolContext, classGroupId: string, on: string): Promise<ClassTimetable> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassReadAccess(tx, ctx, classGroupId, todayInItaly());
      const [classGroup] = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.id, classGroupId));
      if (!classGroup) throw notFound('class_not_found', 'Classe inesistente.');
      const rows = await tx
        .select({
          entry: timetableEntries,
          subjectId: subjects.id,
          subjectName: subjects.name,
          teacherId: users.id,
          teacherName: users.displayName,
        })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
        .innerJoin(users, eq(users.id, teachings.teacherId))
        .where(eq(timetableEntries.classGroupId, classGroupId))
        .orderBy(asc(timetableEntries.weekday), asc(timetableEntries.slot));
      const valid = rows.filter((r) => isValidOn(r.entry, on));
      const annual = await annualMinutesOf(tx, classGroup, on);
      return {
        classGroupId,
        on,
        entries: valid.map((r) => ({
          id: r.entry.id,
          classGroupId: r.entry.classGroupId,
          teachingId: r.entry.teachingId,
          subjectId: r.subjectId,
          subjectName: r.subjectName,
          teacherId: r.teacherId,
          teacherName: r.teacherName,
          weekday: r.entry.weekday,
          slot: r.entry.slot,
          durationMinutes: r.entry.durationMinutes,
          validFrom: r.entry.validFrom,
          validTo: r.entry.validTo,
          resourceId: r.entry.resourceId,
        })),
        weeklyMinutes: weeklyMinutes(valid.map((r) => r.entry)),
        annualMinutes: annual.minutes,
        annualMinutesSource: annual.source,
      };
    });
  }

  /** What a timetable file would do: rows that cannot be applied, each with its reasons. */
  importPreview(ctx: SchoolContext, input: TimetableImport): Promise<TimetableImportPreview> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => (await this.checkImport(tx, input)).preview);
  }

  /** All or nothing: with a single wrong row nothing is applied (the preview says why). */
  importApply(ctx: SchoolContext, input: TimetableImport): Promise<TimetableImportResult> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const { preview, entries } = await this.checkImport(tx, input);
      if (preview.missingColumns.length > 0 || preview.errors.length > 0)
        throw unprocessable(
          'import_has_errors',
          'Il file ha righe da correggere: guarda l’anteprima. Non è stato applicato nulla.',
        );
      if (entries.length > 0)
        await tx.insert(timetableEntries).values(
          entries.map((e) => ({
            id: newId('timetableEntry'),
            schoolId: ctx.schoolId,
            classGroupId: e.classGroupId,
            teachingId: e.teachingId,
            weekday: e.row.weekday,
            slot: e.row.slot,
            durationMinutes: e.row.durationMinutes,
            validFrom: input.validFrom,
            validTo: null,
          })),
        );
      return {
        result: { created: entries.length },
        record: {
          action: 'timetable.import',
          targetId: null,
          details: { validFrom: input.validFrom, created: entries.length },
        },
      };
    });
  }

  private async checkImport(tx: TenantTransaction, input: TimetableImport) {
    const { header, records } = csvRecords(input.csv);
    const missingColumns = TIMETABLE_COLUMNS.filter((c) => !header.includes(c));
    if (missingColumns.length > 0)
      return {
        preview: { missingColumns, rows: records.length, valid: 0, errors: [] },
        entries: [],
      };
    const [year] = await tx
      .select()
      .from(schoolYears)
      .where(
        and(lte(schoolYears.startsOn, input.validFrom), gte(schoolYears.endsOn, input.validFrom)),
      );
    const classes = year
      ? await tx.select().from(classGroups).where(eq(classGroups.schoolYearId, year.id))
      : [];
    const subjectRows = await tx.select().from(subjects);
    const teachers = await tx
      .selectDistinct({ userId: users.id, email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(inArray(memberships.role, ['teacher', 'class_coordinator']));
    const posts = year
      ? await tx.select().from(teachings).where(eq(teachings.schoolYearId, year.id))
      : [];
    const existing = await tx
      .select({ entry: timetableEntries, teacherId: teachings.teacherId })
      .from(timetableEntries)
      .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId));
    const live = existing.filter((r) =>
      rangesOverlap(r.entry, { validFrom: input.validFrom, validTo: null }),
    );

    const parsed = records.map((r) => parseTimetableRow(r));
    const rows = parsed.map((p) => (p.ok ? p.row : null));
    const clashes = timetableClashes(rows);
    const errors: TimetableImportPreview['errors'] = [];
    const entries: { row: TimetableRow; classGroupId: string; teachingId: string }[] = [];
    if (!year)
      errors.push({ line: 1, messages: ['Nessun anno scolastico comprende la data di inizio.'] });
    parsed.forEach((p, i) => {
      const line = i + 2;
      if (!p.ok) {
        errors.push({ line, messages: p.messages });
        return;
      }
      const messages: string[] = [];
      const r = p.row;
      const cls = classes.find((c) => c.level === r.level && c.section.toUpperCase() === r.section);
      if (!cls) messages.push(`La classe ${r.level}ª ${r.section} non esiste in quell’anno.`);
      const subject = subjectRows.find(
        (x) => x.name.trim().toLowerCase() === r.subject.toLowerCase(),
      );
      if (!subject) messages.push(`La materia «${r.subject}» non esiste.`);
      const teacher = teachers.find((t) => t.email.toLowerCase() === r.teacher);
      if (!teacher) messages.push(`Nessun docente della scuola ha l’email ${r.teacher}.`);
      const post =
        cls && subject && teacher
          ? posts.find(
              (x) =>
                x.classGroupId === cls.id &&
                x.subjectId === subject.id &&
                x.teacherId === teacher.userId,
            )
          : undefined;
      if (cls && subject && teacher && !post)
        messages.push('Manca la cattedra: assegna prima il docente alla materia nella classe.');
      const clash = clashes.get(i);
      if (clash) messages.push(clash);
      if (post && teacher) {
        const sameHour = live.filter(
          (e) => e.entry.weekday === r.weekday && e.entry.slot === r.slot,
        );
        if (sameHour.some((e) => e.entry.classGroupId === post.classGroupId))
          messages.push('Nell’orario in vigore la classe ha già quell’ora.');
        else if (sameHour.some((e) => e.teacherId === teacher.userId))
          messages.push('Nell’orario in vigore il docente ha già un’altra classe in quell’ora.');
      }
      if (messages.length > 0) errors.push({ line, messages });
      else if (post) entries.push({ row: r, classGroupId: post.classGroupId, teachingId: post.id });
    });
    return {
      preview: { missingColumns: [], rows: records.length, valid: entries.length, errors },
      entries,
    };
  }
}
