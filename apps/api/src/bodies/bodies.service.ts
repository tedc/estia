import { Injectable } from '@nestjs/common';
import type {
  AddBodyMember,
  Body,
  BodyMeeting,
  BodyMember,
  CancelRequest,
  ConveneMeeting,
  CreateBody,
  CreatedResponse,
  CreateMeetingMinutes,
  RecordAttendance,
  RecordElection,
  Representative,
} from '@registro/contracts';
import {
  agendaItems,
  auditLog,
  bodyMeetings,
  bodyMembers,
  classGroups,
  collegialBodies,
  communicationRecipients,
  communications,
  deliberations,
  electionCandidates,
  elections,
  enrollments,
  guardianships,
  meetingAttendance,
  meetingMinutes,
  memberships,
  students,
  type TenantTransaction,
  teachings,
  users,
} from '@registro/db';
import {
  type AttendanceMovementProblem,
  attendanceMovementProblem,
  type BodyMemberRole,
  bodyRoleMay,
  checkAttendanceRecording,
  checkConvocation,
  deliberationMinutesLine,
  electionOutcome,
  type ItemAttendance,
  meetingMinutesDraft,
  minutesOfPoints,
  newId,
  noticeDaysFor,
  pointsOfMinutes,
  presentCountAtItem,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  hasCapability,
  isAdmin,
  isClassCoordinator,
  requireAnyRole,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardianMayAct } from '../common/guardians';
import { lockAct } from '../common/locks';
import { notify } from '../common/notify';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { collegialSignaturePolicyOfSchool, convocationNoticeOf } from '../school-settings/criteria';

type BodyRow = typeof collegialBodies.$inferSelect;

const REFUSALS = {
  in_the_past: 'La riunione va convocata per una data futura.',
  notice_too_short:
    'Il preavviso è inferiore a quello del regolamento: indica il motivo dell’urgenza.',
  agenda_required: 'Serve un ordine del giorno.',
} as const;

/**
 * The members of a body on `date`: those named for it, and those by right — the teachers of the
 * class and its elected representatives for a class council, every teacher for the teachers'
 * board.
 */
export async function membersOf(
  tx: TenantTransaction,
  body: BodyRow,
  date: string = todayInItaly(),
): Promise<BodyMember[]> {
  const named = await tx
    .select()
    .from(bodyMembers)
    .where(
      and(
        eq(bodyMembers.bodyId, body.id),
        isNull(bodyMembers.cancelledAt),
        lte(bodyMembers.startsOn, date),
        or(isNull(bodyMembers.endsOn), gte(bodyMembers.endsOn, date)),
      ),
    );
  const result: BodyMember[] = named.map((m) => ({
    id: m.id,
    userId: m.userId,
    displayName: m.displayName,
    qualification: m.qualification,
    role: m.role,
    byRight: false,
  }));
  const has = (userId: string) => result.some((m) => m.userId === userId);
  if (body.kind === 'class_council' && body.classGroupId) {
    const teachers = await tx
      .select({ id: users.id, displayName: users.displayName })
      .from(teachings)
      .innerJoin(users, eq(users.id, teachings.teacherId))
      .where(
        and(
          eq(teachings.classGroupId, body.classGroupId),
          or(isNull(teachings.startsOn), lte(teachings.startsOn, date)),
          or(isNull(teachings.endsOn), gte(teachings.endsOn, date)),
        ),
      );
    const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, body.classGroupId));
    for (const t of teachers)
      if (!has(t.id))
        result.push({
          id: null,
          userId: t.id,
          displayName: t.displayName,
          role: cls?.coordinatorId === t.id ? 'chair' : 'teacher',
          byRight: true,
          qualification: null,
        });
    for (const rep of await representativesOf(tx, body.schoolYearId, body.classGroupId))
      if (!rep.userId || !has(rep.userId))
        result.push({
          id: null,
          userId: rep.userId,
          displayName: rep.displayName,
          role: rep.category === 'student' ? 'student_rep' : 'parent_rep',
          byRight: true,
          qualification: null,
        });
  }
  if (body.kind === 'glo' && body.studentId) {
    // The GLO (D.I. 182/2020, art. 3): the teachers of the student's class and the guardians,
    // with the specialists named for it.
    const [enrollment] = await tx
      .select({ classGroupId: enrollments.classGroupId })
      .from(enrollments)
      .where(
        and(
          eq(enrollments.studentId, body.studentId),
          lte(enrollments.startsOn, date),
          or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
        ),
      )
      .limit(1);
    const teachers = enrollment
      ? await tx
          .select({ id: users.id, displayName: users.displayName })
          .from(teachings)
          .innerJoin(users, eq(users.id, teachings.teacherId))
          .where(
            and(
              eq(teachings.classGroupId, enrollment.classGroupId),
              or(isNull(teachings.startsOn), lte(teachings.startsOn, date)),
              or(isNull(teachings.endsOn), gte(teachings.endsOn, date)),
            ),
          )
      : [];
    // The guardians who may act on the student's record: never one a court excluded, nor the
    // parents of a student of age when the school says so.
    const guardians = [];
    for (const g of await tx
      .select({ id: users.id, displayName: users.displayName })
      .from(guardianships)
      .innerJoin(users, eq(users.id, guardianships.userId))
      .where(eq(guardianships.studentId, body.studentId)))
      if (await guardianMayAct(tx, g.id, body.studentId, 'record', date)) guardians.push(g);
    for (const t of teachers)
      if (!has(t.id))
        result.push({
          id: null,
          userId: t.id,
          displayName: t.displayName,
          role: 'teacher',
          byRight: true,
          qualification: null,
        });
    for (const g of guardians)
      if (!has(g.id))
        result.push({
          id: null,
          userId: g.id,
          displayName: g.displayName,
          role: 'member',
          byRight: true,
          qualification: null,
        });
  }
  if (body.kind === 'teachers_board') {
    const teachers = await tx
      .select({ id: users.id, displayName: users.displayName })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(
          inArray(memberships.role, ['teacher', 'class_coordinator']),
          or(isNull(memberships.endsOn), gte(memberships.endsOn, date)),
        ),
      );
    for (const t of teachers)
      if (!has(t.id)) {
        result.push({
          id: null,
          userId: t.id,
          displayName: t.displayName,
          role: 'teacher',
          byRight: true,
          qualification: null,
        });
      }
  }
  return result;
}

/** The elected of a year (and class): the representatives' register. */
async function representativesOf(
  tx: TenantTransaction,
  schoolYearId: string,
  classGroupId?: string | null,
): Promise<Representative[]> {
  const rows = await tx
    .select({ c: electionCandidates, e: elections, studentUser: students.userId })
    .from(electionCandidates)
    .innerJoin(elections, eq(elections.id, electionCandidates.electionId))
    .leftJoin(students, eq(students.id, electionCandidates.studentId))
    .where(
      and(
        eq(elections.schoolYearId, schoolYearId),
        isNull(elections.cancelledAt),
        eq(electionCandidates.elected, true),
        classGroupId ? eq(elections.classGroupId, classGroupId) : undefined,
      ),
    )
    .orderBy(asc(elections.bodyKind), desc(electionCandidates.votes));
  return rows.map(({ c, e, studentUser }) => ({
    candidateId: c.id,
    electionId: e.id,
    bodyKind: e.bodyKind,
    classGroupId: e.classGroupId,
    category: e.category,
    displayName: c.displayName,
    studentId: c.studentId,
    userId: c.userId ?? studentUser ?? null,
    votes: c.votes,
    heldOn: e.heldOn,
  }));
}

/**
 * Collegial bodies: members (named and by right), convocations with notice and agenda, attendance,
 * minutes in versions, and the register of elected representatives.
 */
@Injectable()
export class BodiesService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateBody): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('collegialBody');
    return this.actions.write(ctx, async (tx) => {
      if ((input.kind === 'class_council') !== Boolean(input.classGroupId))
        throw badRequest(
          'class_council_class',
          'Il consiglio di classe, e solo lui, ha una classe.',
        );
      if ((input.kind === 'glo') !== Boolean(input.studentId))
        throw badRequest('glo_student', 'Il GLO, e solo lui, è di uno studente.');
      if (input.studentId) {
        const [student] = await tx
          .select({ id: students.id })
          .from(students)
          .where(eq(students.id, input.studentId));
        if (!student) throw notFound('student_not_found', 'Studente inesistente.');
        const [existing] = await tx
          .select({ id: collegialBodies.id })
          .from(collegialBodies)
          .where(
            and(
              eq(collegialBodies.studentId, input.studentId),
              eq(collegialBodies.schoolYearId, input.schoolYearId),
              isNull(collegialBodies.cancelledAt),
            ),
          );
        if (existing)
          throw unprocessable('glo_exists', 'Lo studente ha già un GLO per questo anno.');
      }
      await tx.insert(collegialBodies).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        kind: input.kind,
        name: input.name,
        classGroupId: input.classGroupId ?? null,
        studentId: input.studentId ?? null,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'body.create', targetId: id, details: { ...input } },
      };
    });
  }

  /** A GLO tells that a student has a PEI: only who keeps special-category data sees it listed. */
  list(ctx: SchoolContext, schoolYearId?: string): Promise<Body[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(collegialBodies)
        .where(
          and(
            schoolYearId ? eq(collegialBodies.schoolYearId, schoolYearId) : undefined,
            hasCapability(ctx, 'students.special') ? undefined : isNull(collegialBodies.studentId),
          ),
        )
        .orderBy(asc(collegialBodies.kind), asc(collegialBodies.name));
      return rows.map(bodyOf);
    });
  }

  addMember(ctx: SchoolContext, bodyId: string, input: AddBodyMember): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('bodyMember');
    return this.actions.write(ctx, async (tx) => {
      await this.body(tx, bodyId);
      if (input.userId) await requireSchoolMember(tx, input.userId);
      await tx.insert(bodyMembers).values({
        id,
        schoolId: ctx.schoolId,
        bodyId,
        userId: input.userId ?? null,
        displayName: input.displayName,
        qualification: input.qualification ?? null,
        role: input.role,
        startsOn: input.startsOn,
        endsOn: input.endsOn ?? null,
      });
      return {
        result: { id },
        record: { action: 'body.member', targetId: id, details: { bodyId, role: input.role } },
      };
    });
  }

  removeMember(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(bodyMembers).where(eq(bodyMembers.id, id));
      if (!row) throw notFound('body_member_not_found', 'Componente inesistente.');
      await tx
        .update(bodyMembers)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(bodyMembers.id, id));
      return {
        result: { id },
        record: { action: 'body.member_cancel', targetId: id, details: input },
      };
    });
  }

  members(ctx: SchoolContext, bodyId: string): Promise<BodyMember[]> {
    return this.actions.read(ctx, async (tx) => {
      const body = await this.body(tx, bodyId);
      const members = await membersOf(tx, body);
      if (!isAdmin(ctx) && !members.some((m) => m.userId === ctx.userId))
        throw forbidden('not_a_member', 'Vedono i componenti dell’organo e la segreteria.');
      return members;
    });
  }

  /** Convening: notice and agenda checked; the members are invited and, if asked, notified. */
  convene(ctx: SchoolContext, bodyId: string, input: ConveneMeeting): Promise<CreatedResponse> {
    const id = newId('bodyMeeting');
    return this.actions.write(ctx, async (tx) => {
      const body = await this.body(tx, bodyId);
      await requireBodyRole(tx, ctx, body, 'convene');
      const check = checkConvocation({
        now: new Date(),
        scheduledAt: new Date(input.scheduledAt),
        noticeDays: noticeDaysFor(body.kind, await convocationNoticeOf(tx)),
        urgent: Boolean(input.urgentReason),
        agendaItems: input.agenda.length,
      });
      if (!check.ok) throw unprocessable(check.reason, REFUSALS[check.reason]);
      await tx.insert(bodyMeetings).values({
        id,
        schoolId: ctx.schoolId,
        bodyId,
        scheduledAt: new Date(input.scheduledAt),
        place: input.place,
        onlineUrl: input.onlineUrl ?? null,
        urgentReason: input.urgentReason ?? null,
        convenedBy: ctx.userId,
      });
      await tx.insert(agendaItems).values(
        input.agenda.map((title, i) => ({
          id: newId('agendaItem'),
          schoolId: ctx.schoolId,
          meetingId: id,
          position: i + 1,
          title,
        })),
      );
      const members = await membersOf(tx, body, input.scheduledAt.slice(0, 10));
      if (members.length)
        await tx.insert(meetingAttendance).values(
          members.map((m) => ({
            id: newId('meetingAttendance'),
            schoolId: ctx.schoolId,
            meetingId: id,
            userId: m.userId,
            displayName: m.displayName,
            qualification: m.qualification,
            role: m.role,
          })),
        );
      const invited = [
        ...new Set(members.map((m) => m.userId).filter((u): u is string => u !== null)),
      ];
      if (input.notify && invited.length) {
        const communicationId = newId('communication');
        await tx.insert(communications).values({
          id: communicationId,
          schoolId: ctx.schoolId,
          authorId: ctx.userId,
          scope: 'people',
          audience: { userIds: invited, bodyMeetingId: id },
          title: `Convocazione: ${body.name}`,
          body: [
            `${body.name} è convocato il ${input.scheduledAt} presso ${input.place}.`,
            '',
            'Ordine del giorno:',
            ...input.agenda.map((a, i) => `${i + 1}. ${a}`),
          ].join('\n'),
        });
        await tx
          .insert(communicationRecipients)
          .values(invited.map((userId) => ({ schoolId: ctx.schoolId, communicationId, userId })));
        await notify(tx, ctx.userId, ctx.schoolId, {
          kind: 'communication',
          targetId: communicationId,
          userIds: invited,
        });
      }
      return {
        result: { id },
        record: {
          action: 'body.convene',
          targetId: id,
          details: { bodyId, invited: members.length },
        },
      };
    });
  }

  cancelMeeting(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'meeting', id);
      const { body } = await meetingOf(tx, id);
      await requireBodyRole(tx, ctx, body, 'convene');
      // A meeting held, with approved minutes, is an act: it is not cancelled afterwards.
      const [approved] = await tx
        .select({ id: meetingMinutes.id })
        .from(meetingMinutes)
        .where(and(eq(meetingMinutes.meetingId, id), isNotNull(meetingMinutes.approvedAt)))
        .limit(1);
      if (approved)
        throw unprocessable('minutes_approved', 'Il verbale della riunione è già approvato.');
      await tx
        .update(bodyMeetings)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(bodyMeetings.id, id));
      return {
        result: { id },
        record: { action: 'body.meeting_cancel', targetId: id, details: input },
      };
    });
  }

  meetings(ctx: SchoolContext, bodyId: string): Promise<BodyMeeting[]> {
    return this.auditedForGlo(ctx, bodyId, 'body.glo_meetings_read', async (tx) => {
      const rows = await tx
        .select()
        .from(bodyMeetings)
        .where(eq(bodyMeetings.bodyId, bodyId))
        .orderBy(desc(bodyMeetings.scheduledAt));
      const result: BodyMeeting[] = [];
      for (const row of rows) {
        const detail = await meetingDetail(tx, row.id);
        if (await mayReadMeeting(tx, ctx, detail)) result.push(detail);
      }
      return result;
    });
  }

  /** Readers: who was convened, and the administration. */
  getMeeting(ctx: SchoolContext, id: string): Promise<BodyMeeting> {
    return this.auditedForGlo(
      ctx,
      null,
      'body.glo_meeting_read',
      async (tx) => {
        const detail = await meetingDetail(tx, id);
        if (!(await mayReadMeeting(tx, ctx, detail)))
          throw notFound('body_meeting_not_found', 'Riunione inesistente.');
        return detail;
      },
      id,
    );
  }

  /**
   * The meetings and minutes of a GLO are about one student's disability (GDPR art. 9): every read
   * leaves a row in `audit_log`, like the PEI. Other bodies are read without one.
   */
  private async auditedForGlo<T>(
    ctx: SchoolContext,
    bodyId: string | null,
    action: string,
    work: (tx: TenantTransaction) => Promise<T>,
    meetingId?: string,
  ): Promise<T> {
    return this.actions.read(ctx, async (tx) => {
      const body = bodyId
        ? await this.body(tx, bodyId)
        : meetingId
          ? (await meetingOf(tx, meetingId)).body
          : null;
      const result = await work(tx);
      if (body?.kind === 'glo')
        await tx.insert(auditLog).values({
          id: newId('audit'),
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorKind: 'human',
          action,
          targetId: meetingId ?? body.id,
          details: { bodyId: body.id, studentId: body.studentId, signInMethod: ctx.signInMethod },
        });
      return result;
    });
  }

  recordAttendance(
    ctx: SchoolContext,
    id: string,
    input: RecordAttendance,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const { body, meeting } = await meetingOf(tx, id);
      await requireBodyRole(tx, ctx, body, 'attendance');
      refuseCancelled(meeting);
      // From the signed sheet or directly in the register, as the school takes them (HYB-7).
      const how = checkAttendanceRecording(
        (await collegialSignaturePolicyOfSchool(tx)).attendance,
        input.fromSheet,
      );
      if (!how.ok)
        throw unprocessable(
          how.reason,
          how.reason === 'paper_not_used'
            ? 'La scuola non usa il foglio presenze: segna le presenze nel registro.'
            : 'La scuola prende le presenze dal foglio firmato: registrale dal foglio.',
        );
      const rows = await tx
        .select()
        .from(meetingAttendance)
        .where(eq(meetingAttendance.meetingId, id));
      const agenda = await tx
        .select({ id: agendaItems.id, position: agendaItems.position })
        .from(agendaItems)
        .where(eq(agendaItems.meetingId, id));
      const positionOf = (itemId: string | null | undefined) => {
        if (!itemId) return null;
        const item = agenda.find((a) => a.id === itemId);
        if (!item)
          throw badRequest(
            'agenda_item_not_in_meeting',
            'Chi entra o esce lo fa a un punto dell’ordine del giorno della seduta.',
          );
        return item.position;
      };
      const movements: {
        attendanceId: string;
        leftBefore: string | null;
        arrivedAt: string | null;
      }[] = [];
      for (const entry of input.entries) {
        if (!rows.some((r) => r.id === entry.attendanceId))
          throw badRequest('not_convened', 'Una persona indicata non è tra i convocati.');
        const leftBefore = entry.leftBeforeAgendaItemId ?? null;
        const arrivedAt = entry.arrivedAtAgendaItemId ?? null;
        const problem = attendanceMovementProblem({
          present: entry.present,
          leftBeforePosition: positionOf(leftBefore),
          arrivedAtPosition: positionOf(arrivedAt),
        });
        if (problem) throw unprocessable(problem, MOVEMENT_REFUSALS[problem]);
        if (leftBefore || arrivedAt)
          movements.push({ attendanceId: entry.attendanceId, leftBefore, arrivedAt });
        await tx
          .update(meetingAttendance)
          .set({
            present: entry.present,
            justified: entry.present ? false : entry.justified,
            leftBeforeAgendaItemId: leftBefore,
            arrivedAtAgendaItemId: arrivedAt,
            source: how.source,
            recordedBy: ctx.userId,
            recordedAt: new Date(),
          })
          .where(eq(meetingAttendance.id, entry.attendanceId));
      }
      return {
        result: { id },
        record: {
          action: 'body.attendance',
          targetId: id,
          details: { entries: input.entries.length, movements, source: how.source },
        },
      };
    });
  }

  addMinutes(
    ctx: SchoolContext,
    id: string,
    input: CreateMeetingMinutes,
  ): Promise<CreatedResponse> {
    const minutesId = newId('meetingMinutes');
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'meeting', id);
      const { body, meeting } = await meetingOf(tx, id);
      await requireBodyRole(tx, ctx, body, 'minutes');
      refuseCancelled(meeting);
      const versions = await tx
        .select()
        .from(meetingMinutes)
        .where(eq(meetingMinutes.meetingId, id))
        .orderBy(desc(meetingMinutes.version));
      if (versions.some((v) => v.approvedAt))
        throw unprocessable('minutes_approved', 'Il verbale è già approvato.');
      let text = input.body;
      if (input.points) {
        const agenda = await tx
          .select({ id: agendaItems.id, position: agendaItems.position, title: agendaItems.title })
          .from(agendaItems)
          .where(eq(agendaItems.meetingId, id));
        if (input.points.some((p) => !agenda.some((a) => a.id === p.agendaItemId)))
          throw badRequest(
            'agenda_item_not_in_meeting',
            'Ogni punto del verbale deve essere all’ordine del giorno della seduta.',
          );
        text = minutesOfPoints(agenda, input.points);
      }
      if (!text) {
        const detail = await meetingDetail(tx, id);
        text = meetingMinutesDraft({
          bodyName: body.name,
          scheduledAt: meeting.scheduledAt.toISOString(),
          place: meeting.place,
          present: detail.attendance.filter((a) => a.present).map((a) => a.displayName),
          absent: detail.attendance
            .filter((a) => a.present === false)
            .map((a) => `${a.displayName}${a.justified ? ' (giustificato)' : ''}`),
          agenda: detail.agenda.map((a) => a.title),
          deliberations: await deliberationLinesOf(tx, id, meeting.scheduledAt),
          movements: detail.attendance.flatMap((a) => {
            const at = (itemId: string | null) =>
              detail.agenda.find((item) => item.id === itemId)?.position;
            const left = at(a.leftBeforeAgendaItemId);
            const arrived = at(a.arrivedAtAgendaItemId);
            return [
              ...(arrived
                ? [{ name: a.displayName, position: arrived, kind: 'arrived' as const }]
                : []),
              ...(left ? [{ name: a.displayName, position: left, kind: 'left' as const }] : []),
            ];
          }),
        });
      }
      const version = (versions[0]?.version ?? 0) + 1;
      await tx.insert(meetingMinutes).values({
        id: minutesId,
        schoolId: ctx.schoolId,
        meetingId: id,
        version,
        body: text,
        createdBy: ctx.userId,
      });
      return {
        result: { id: minutesId },
        record: { action: 'body.minutes', targetId: minutesId, details: { version } },
      };
    });
  }

  approveMinutes(ctx: SchoolContext, id: string, version: number): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'meeting', id);
      const { body, meeting } = await meetingOf(tx, id);
      await requireBodyRole(tx, ctx, body, 'convene');
      refuseCancelled(meeting);
      const versions = await tx
        .select()
        .from(meetingMinutes)
        .where(eq(meetingMinutes.meetingId, id))
        .orderBy(desc(meetingMinutes.version));
      const row = versions.find((v) => v.version === version);
      if (!row) throw notFound('minutes_not_found', 'Versione del verbale inesistente.');
      if (versions[0]?.version !== version)
        throw unprocessable('minutes_not_latest', 'Si approva l’ultima versione del verbale.');
      await tx
        .update(meetingMinutes)
        .set({ approvedAt: new Date(), approvedBy: ctx.userId })
        .where(eq(meetingMinutes.id, row.id));
      return {
        result: { id: row.id },
        record: { action: 'body.minutes_approve', targetId: row.id, details: { version } },
      };
    });
  }

  /** The results of an election: the domain decides the elected, a tie needs the draw. */
  recordElection(ctx: SchoolContext, input: RecordElection): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('election');
    return this.actions.write(ctx, async (tx) => {
      if (input.bodyKind === 'glo')
        throw badRequest('glo_not_elected', 'Il GLO non ha componenti elette.');
      if ((input.bodyKind === 'class_council') !== Boolean(input.classGroupId))
        throw badRequest(
          'class_council_class',
          'Le elezioni del consiglio di classe indicano la classe.',
        );
      for (const c of input.candidates) if (c.userId) await requireSchoolMember(tx, c.userId);
      const ids = input.candidates.map(() => newId('electionCandidate'));
      const outcome = electionOutcome(
        input.candidates.map((c, i) => ({ id: ids[i] as string, votes: c.votes })),
        input.seats,
        input.drawn.map((i) => ids[i] as string).filter(Boolean),
      );
      if (!outcome.ok)
        throw unprocessable(
          outcome.reason,
          outcome.reason === 'tie_needs_draw'
            ? 'Parità per l’ultimo seggio: indica chi è stato sorteggiato.'
            : 'Il sorteggio deve indicare, tra i pari, tanti eletti quanti seggi restano.',
        );
      await tx.insert(elections).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        bodyKind: input.bodyKind,
        classGroupId: input.classGroupId ?? null,
        category: input.category,
        seats: input.seats,
        heldOn: input.heldOn,
        recordedBy: ctx.userId,
      });
      await tx.insert(electionCandidates).values(
        input.candidates.map((c, i) => ({
          id: ids[i] as string,
          schoolId: ctx.schoolId,
          electionId: id,
          displayName: c.displayName,
          studentId: c.studentId ?? null,
          userId: c.userId ?? null,
          votes: c.votes,
          elected: outcome.elected.includes(ids[i] as string),
        })),
      );
      return {
        result: { id },
        record: {
          action: 'election.record',
          targetId: id,
          details: {
            bodyKind: input.bodyKind,
            category: input.category,
            elected: outcome.elected.length,
          },
        },
      };
    });
  }

  cancelElection(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(elections).where(eq(elections.id, id));
      if (!row) throw notFound('election_not_found', 'Elezione inesistente.');
      await tx.update(elections).set(cancellationBy(ctx, input.reason)).where(eq(elections.id, id));
      return {
        result: { id },
        record: { action: 'election.cancel', targetId: id, details: input },
      };
    });
  }

  /** The register of elected representatives: names and votes of the elected, for the school. */
  representatives(
    ctx: SchoolContext,
    schoolYearId: string,
    classGroupId?: string,
  ): Promise<Representative[]> {
    // Names, votes and links to the students of the elected: for the staff, not for every family.
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) => representativesOf(tx, schoolYearId, classGroupId));
  }

  private async body(tx: TenantTransaction, id: string): Promise<BodyRow> {
    const [row] = await tx.select().from(collegialBodies).where(eq(collegialBodies.id, id));
    if (!row) throw notFound('body_not_found', 'Organo inesistente.');
    return row;
  }
}

/** The deliberations of a meeting (not annulled), worded for the minutes under their item. */
async function deliberationLinesOf(tx: TenantTransaction, meetingId: string, at: Date) {
  const rows = await tx
    .select({ d: deliberations, position: agendaItems.position })
    .from(deliberations)
    .innerJoin(agendaItems, eq(agendaItems.id, deliberations.agendaItemId))
    .where(and(eq(deliberations.meetingId, meetingId), isNull(deliberations.cancelledAt)))
    .orderBy(asc(deliberations.number));
  const meetingDate = todayInItaly(at);
  return rows.map(({ d, position }) => ({
    position,
    line: deliberationMinutesLine({ ...d, meetingDate }),
  }));
}

const MOVEMENT_REFUSALS: Record<AttendanceMovementProblem, string> = {
  movement_needs_present: 'Entra o esce durante la seduta solo chi è segnato presente.',
  left_before_first_item: 'Chi esce prima del primo punto è assente: togli la presenza.',
  arrived_at_first_item: 'Chi arriva al primo punto è presente dall’inizio: togli l’entrata.',
  left_before_arriving:
    'Chi entra in ritardo esce a un punto successivo a quello in cui è entrato.',
};

/**
 * The attendance of a meeting with the positions of the items each member entered at or left
 * before: what `presentAtItem` counts for the quorum of one item.
 */
export function itemAttendanceOf(
  attendance: readonly {
    present: boolean | null;
    leftBeforeAgendaItemId: string | null;
    arrivedAtAgendaItemId: string | null;
  }[],
  agenda: readonly { id: string; position: number }[],
): ItemAttendance[] {
  const at = (itemId: string | null) => agenda.find((item) => item.id === itemId)?.position ?? null;
  return attendance.map((a) => ({
    present: a.present,
    leftBeforePosition: at(a.leftBeforeAgendaItemId),
    arrivedAtPosition: at(a.arrivedAtAgendaItemId),
  }));
}

export async function meetingOf(tx: TenantTransaction, id: string) {
  const [row] = await tx
    .select({ meeting: bodyMeetings, body: collegialBodies })
    .from(bodyMeetings)
    .innerJoin(collegialBodies, eq(collegialBodies.id, bodyMeetings.bodyId))
    .where(eq(bodyMeetings.id, id));
  if (!row) throw notFound('body_meeting_not_found', 'Riunione inesistente.');
  return row;
}
export async function meetingDetail(tx: TenantTransaction, id: string): Promise<BodyMeeting> {
  const { meeting } = await meetingOf(tx, id);
  const agenda = await tx
    .select()
    .from(agendaItems)
    .where(eq(agendaItems.meetingId, id))
    .orderBy(asc(agendaItems.position));
  const attendance = await tx
    .select()
    .from(meetingAttendance)
    .where(eq(meetingAttendance.meetingId, id))
    .orderBy(asc(meetingAttendance.displayName));
  const minutes = await tx
    .select()
    .from(meetingMinutes)
    .where(eq(meetingMinutes.meetingId, id))
    .orderBy(asc(meetingMinutes.version));
  return {
    id: meeting.id,
    bodyId: meeting.bodyId,
    scheduledAt: meeting.scheduledAt.toISOString(),
    place: meeting.place,
    onlineUrl: meeting.onlineUrl,
    urgentReason: meeting.urgentReason,
    agenda: agenda.map((a) => ({
      id: a.id,
      position: a.position,
      title: a.title,
      presentCount: attendance.some((m) => m.present !== null)
        ? presentCountAtItem(itemAttendanceOf(attendance, agenda), a.position)
        : null,
    })),
    attendance: attendance.map((a) => ({
      id: a.id,
      userId: a.userId,
      displayName: a.displayName,
      qualification: a.qualification,
      role: a.role,
      present: a.present,
      justified: a.justified,
      leftBeforeAgendaItemId: a.leftBeforeAgendaItemId,
      arrivedAtAgendaItemId: a.arrivedAtAgendaItemId,
    })),
    minutes: minutes.map((m) => ({
      version: m.version,
      body: m.body,
      points: pointsOfMinutes(m.body, agenda),
      createdBy: m.createdBy,
      approvedAt: m.approvedAt?.toISOString() ?? null,
      id: m.id,
    })),
    cancellation: cancellationOf(meeting),
  };
}
export async function requireBodyRole(
  tx: TenantTransaction,
  ctx: SchoolContext,
  body: BodyRow,
  act: 'convene' | 'attendance' | 'minutes',
) {
  if (isAdmin(ctx)) return;
  let role: BodyMemberRole | null =
    (await membersOf(tx, body)).find((m) => m.userId === ctx.userId && !m.byRight)?.role ?? null;
  if (
    role === null &&
    body.kind === 'class_council' &&
    body.classGroupId &&
    (await isClassCoordinator(tx, ctx, body.classGroupId, todayInItaly()))
  )
    role = 'chair';
  if (!bodyRoleMay(role, act))
    throw forbidden(
      'body_role_required',
      'Lo fa chi presiede l’organo (o il segretario per il verbale).',
    );
}
/**
 * A person named in a body or among the candidates belongs to the school today: the users table
 * is global, and a member of a body reads its minutes.
 */
async function requireSchoolMember(tx: TenantTransaction, userId: string) {
  const today = todayInItaly();
  const [row] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
      ),
    )
    .limit(1);
  if (!row) throw badRequest('not_a_school_member', 'La persona non fa parte della scuola.');
}

/** Nothing is recorded in a cancelled meeting: attendance, minutes, approvals. */
function refuseCancelled(meeting: { cancelledAt: Date | null }) {
  if (meeting.cancelledAt)
    throw unprocessable('meeting_cancelled', 'La riunione è stata annullata.');
}

/** For attachments of minutes: read like the meeting, write like the minutes. */
export async function requireMeetingAccess(
  tx: TenantTransaction,
  ctx: SchoolContext,
  meetingId: string,
  mode: 'read' | 'write',
) {
  if (mode === 'write') {
    const { body } = await meetingOf(tx, meetingId);
    return requireBodyRole(tx, ctx, body, 'minutes');
  }
  const detail = await meetingDetail(tx, meetingId);
  if (!(await mayReadMeeting(tx, ctx, detail)))
    throw forbidden('attachment_access_denied', 'Non puoi vedere questo verbale.');
}

/**
 * Who reads a meeting: the administration and who was convened. For a GLO, a guardian convened
 * reads it only while they may act on the student's record: an exclusion by a court, or the
 * student coming of age when the school says so, closes the minutes to them too.
 */
async function mayReadMeeting(
  tx: TenantTransaction,
  ctx: SchoolContext,
  detail: BodyMeeting,
): Promise<boolean> {
  const { body } = await meetingOf(tx, detail.id);
  const glo = body.kind === 'glo' && body.studentId !== null;
  // A GLO is about a student's disability: the administration reads it with `students.special`.
  if (glo ? hasCapability(ctx, 'students.special') : isAdmin(ctx)) return true;
  if (!detail.attendance.some((a) => a.userId === ctx.userId)) return false;
  if (!glo || !body.studentId) return true;
  const [guardian] = await tx
    .select({ id: guardianships.id })
    .from(guardianships)
    .where(and(eq(guardianships.studentId, body.studentId), eq(guardianships.userId, ctx.userId)));
  if (!guardian) return true;
  return guardianMayAct(tx, ctx.userId, body.studentId, 'record', todayInItaly());
}
function bodyOf(row: BodyRow): Body {
  return {
    id: row.id,
    schoolYearId: row.schoolYearId,
    kind: row.kind,
    name: row.name,
    classGroupId: row.classGroupId,
    studentId: row.studentId,
    cancellation: cancellationOf(row),
  };
}
