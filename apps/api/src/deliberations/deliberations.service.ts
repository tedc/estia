import { Injectable } from '@nestjs/common';
import type {
  AssessmentLimits,
  CancelRequest,
  CreatedResponse,
  Deliberation,
  RecordDeliberation,
  RecordedDeliberation,
  SetAssessmentLimits,
} from '@registro/contracts';
import {
  agendaItems,
  bodyMeetings,
  collegialBodies,
  deliberationLinks,
  deliberations,
  meetingAttendance,
  meetingMinutes,
  schools,
  type TenantTransaction,
} from '@registro/db';
import {
  type BodyKind,
  deliberationReference,
  isPublicRegister,
  newId,
  presentCountAtItem,
  voteOutcome,
} from '@registro/domain';
import { and, asc, desc, eq, isNotNull, max, sql } from 'drizzle-orm';
import { itemAttendanceOf, meetingOf, membersOf, requireBodyRole } from '../bodies/bodies.service';
import {
  hasAnyRole,
  isAdmin,
  PRESIDENZA_ROLES,
  requireAnyRole,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { deliberationRulesOf, publicRegisterKindsOf } from '../school-settings/criteria';
import { linkDeliberation, requireAuthorisingDeliberation } from './authorising';

const REFUSALS = {
  quorum_not_reached: 'Manca il numero legale: registra le presenze della riunione.',
  votes_exceed_present: 'I votanti superano i presenti.',
  no_votes: 'Nessun voto espresso.',
  chair_vote_required: 'Parità: indica come ha votato il presidente, il cui voto prevale.',
  chair_vote_not_allowed:
    'Nel voto segreto il voto del presidente non è noto e non prevale: in parità la proposta è respinta.',
  ballots_not_allowed: 'Schede bianche e nulle si contano solo nel voto segreto.',
} as const;

/** Refusals of a request that cannot be: 400, not 422 (the votes are fine, the shape is not). */
const BAD_REQUESTS: ReadonlySet<keyof typeof REFUSALS> = new Set([
  'chair_vote_not_allowed',
  'ballots_not_allowed',
]);

/** Who deliberates the limits on assessments: the teachers' board or the school council. */
const LIMITS_BODIES: readonly BodyKind[] = ['teachers_board', 'school_council'];

type Row = typeof deliberations.$inferSelect;

/**
 * Deliberations: recorded on an item of a meeting's agenda with the quorum and an open or secret vote,
 * numbered per body without holes, annulled and never changed; the acts they authorise.
 */
@Injectable()
export class DeliberationsService {
  constructor(private readonly actions: SchoolActions) {}

  record(
    ctx: SchoolContext,
    meetingId: string,
    input: RecordDeliberation,
  ): Promise<RecordedDeliberation> {
    const id = newId('deliberation');
    return this.actions.write(ctx, async (tx) => {
      const { meeting, body } = await meetingOf(tx, meetingId);
      await requireBodyRole(tx, ctx, body, 'minutes');
      if (meeting.cancelledAt)
        throw unprocessable('meeting_cancelled', 'La riunione è stata annullata.');
      // Approved minutes close the meeting: nothing is deliberated in it afterwards.
      const [approved] = await tx
        .select({ id: meetingMinutes.id })
        .from(meetingMinutes)
        .where(and(eq(meetingMinutes.meetingId, meetingId), isNotNull(meetingMinutes.approvedAt)))
        .limit(1);
      if (approved)
        throw unprocessable('minutes_approved', 'Il verbale della riunione è già approvato.');
      const [item] = await tx
        .select()
        .from(agendaItems)
        .where(eq(agendaItems.id, input.agendaItemId));
      if (!item || item.meetingId !== meetingId)
        throw notFound('agenda_item_not_found', 'Il punto non è nell’ordine del giorno.');
      // One deliberation at a time per body: the next number is read and taken under the lock and
      // committed with the deliberation, so numbers have no holes and no duplicates.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`deliberations:${body.id}`}))`);
      const attendance = await tx
        .select({
          present: meetingAttendance.present,
          leftBeforeAgendaItemId: meetingAttendance.leftBeforeAgendaItemId,
          arrivedAtAgendaItemId: meetingAttendance.arrivedAtAgendaItemId,
        })
        .from(meetingAttendance)
        .where(eq(meetingAttendance.meetingId, meetingId));
      const voting = input.voting ?? 'open';
      const agenda = await tx
        .select({ id: agendaItems.id, position: agendaItems.position })
        .from(agendaItems)
        .where(eq(agendaItems.meetingId, meetingId));
      const vote = voteOutcome({
        voting,
        blankBallots: input.blankBallots ?? 0,
        invalidBallots: input.invalidBallots ?? 0,
        members: attendance.length,
        // Who was there for this item: one who left before it or arrived after it is not (DEL-2).
        present: presentCountAtItem(itemAttendanceOf(attendance, agenda), item.position),
        votesFor: input.votesFor,
        votesAgainst: input.votesAgainst,
        abstentions: input.abstentions,
        chairVote: input.chairVote ?? null,
        // The school's regulations (`/school/deliberation-settings`), the law's by default.
        ...(await deliberationRulesOf(tx, body.kind)),
      });
      if (!vote.ok)
        throw (BAD_REQUESTS.has(vote.reason) ? badRequest : unprocessable)(
          vote.reason,
          REFUSALS[vote.reason],
        );
      const [last] = await tx
        .select({ number: max(deliberations.number) })
        .from(deliberations)
        .where(eq(deliberations.bodyId, body.id));
      const number = (last?.number ?? 0) + 1;
      await tx.insert(deliberations).values({
        id,
        schoolId: ctx.schoolId,
        bodyId: body.id,
        schoolYearId: body.schoolYearId,
        meetingId,
        agendaItemId: item.id,
        number,
        title: input.title,
        text: input.text,
        membersCount: vote.quorum.members,
        presentCount: vote.quorum.present,
        votesFor: input.votesFor,
        votesAgainst: input.votesAgainst,
        abstentions: input.abstentions,
        voting,
        blankBallots: input.blankBallots ?? 0,
        invalidBallots: input.invalidBallots ?? 0,
        chairVote: input.chairVote ?? null,
        decidedByChair: vote.decidedByChair,
        outcome: vote.outcome,
        recordedBy: ctx.userId,
      });
      const reference = deliberationReference(number, todayInItaly(meeting.scheduledAt));
      return {
        result: { id, number, outcome: vote.outcome, reference },
        record: {
          action: 'deliberation.record',
          targetId: id,
          details: {
            bodyId: body.id,
            meetingId,
            number,
            outcome: vote.outcome,
            votesFor: input.votesFor,
            votesAgainst: input.votesAgainst,
            abstentions: input.abstentions,
            voting,
            ...(voting === 'secret'
              ? {
                  blankBallots: input.blankBallots ?? 0,
                  invalidBallots: input.invalidBallots ?? 0,
                }
              : {}),
            present: vote.quorum.present,
            members: vote.quorum.members,
          },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.row(tx, id);
      const { body } = await meetingOf(tx, row.meetingId);
      await requireBodyRole(tx, ctx, body, 'convene');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'La delibera è già annullata.');
      await tx
        .update(deliberations)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(deliberations.id, id));
      return {
        result: { id },
        record: { action: 'deliberation.cancel', targetId: id, details: input },
      };
    });
  }

  /** The register of the deliberations of a body (of one school year), by number. */
  register(ctx: SchoolContext, bodyId: string): Promise<Deliberation[]> {
    return this.actions.read(ctx, async (tx) => {
      const [body] = await tx.select().from(collegialBodies).where(eq(collegialBodies.id, bodyId));
      if (!body) throw notFound('body_not_found', 'Organo inesistente.');
      await requireRegisterAccess(tx, ctx, body);
      const rows = await this.rows(tx, eq(deliberations.bodyId, bodyId));
      return rows;
    });
  }

  get(ctx: SchoolContext, id: string): Promise<Deliberation> {
    return this.actions.read(ctx, async (tx) => {
      const [found] = await this.rows(tx, eq(deliberations.id, id));
      if (!found) throw notFound('deliberation_not_found', 'Delibera inesistente.');
      const [body] = await tx
        .select()
        .from(collegialBodies)
        .where(eq(collegialBodies.id, found.bodyId));
      if (body) await requireRegisterAccess(tx, ctx, body);
      const links = await tx
        .select()
        .from(deliberationLinks)
        .where(eq(deliberationLinks.deliberationId, id))
        .orderBy(asc(deliberationLinks.createdAt));
      return {
        ...found,
        links: links.map((l) => ({
          id: l.id,
          kind: l.kind,
          targetId: l.targetId,
          createdBy: l.createdBy,
          createdAt: l.createdAt.toISOString(),
        })),
      };
    });
  }

  /** The presidenza changes the limits on assessments, citing the deliberation that sets them. */
  assessmentLimits(ctx: SchoolContext): Promise<AssessmentLimits> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const [school] = await tx
        .select({
          maxPerDay: schools.maxAssessmentsPerDay,
          maxPerWeek: schools.maxAssessmentsPerWeek,
        })
        .from(schools);
      const [link] = await tx
        .select({ d: deliberations, at: bodyMeetings.scheduledAt })
        .from(deliberationLinks)
        .innerJoin(deliberations, eq(deliberations.id, deliberationLinks.deliberationId))
        .innerJoin(bodyMeetings, eq(bodyMeetings.id, deliberations.meetingId))
        .where(
          and(
            eq(deliberationLinks.kind, 'assessment_limits'),
            eq(deliberationLinks.targetId, ctx.schoolId),
          ),
        )
        .orderBy(desc(deliberationLinks.createdAt))
        .limit(1);
      return {
        maxPerDay: school?.maxPerDay ?? 2,
        maxPerWeek: school?.maxPerWeek ?? null,
        deliberation: link
          ? {
              id: link.d.id,
              reference: deliberationReference(link.d.number, todayInItaly(link.at)),
              title: link.d.title,
            }
          : null,
      };
    });
  }

  setAssessmentLimits(ctx: SchoolContext, input: SetAssessmentLimits): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const deliberation = await requireAuthorisingDeliberation(
        tx,
        input.deliberationId,
        LIMITS_BODIES,
      );
      const [before] = await tx
        .select({
          maxPerDay: schools.maxAssessmentsPerDay,
          maxPerWeek: schools.maxAssessmentsPerWeek,
        })
        .from(schools)
        .where(eq(schools.id, ctx.schoolId));
      await tx
        .update(schools)
        .set({ maxAssessmentsPerDay: input.maxPerDay, maxAssessmentsPerWeek: input.maxPerWeek })
        .where(eq(schools.id, ctx.schoolId));
      await linkDeliberation(tx, ctx, input.deliberationId, 'assessment_limits', ctx.schoolId);
      return {
        result: { id: ctx.schoolId },
        record: {
          action: 'school.assessment_limits',
          targetId: ctx.schoolId,
          details: {
            before: before ?? null,
            maxPerDay: input.maxPerDay,
            maxPerWeek: input.maxPerWeek,
            deliberationId: input.deliberationId,
            reference: deliberation.reference,
          },
        },
      };
    });
  }

  private async rows(
    tx: TenantTransaction,
    where: ReturnType<typeof and>,
  ): Promise<Deliberation[]> {
    const rows = await tx
      .select({ d: deliberations, at: bodyMeetings.scheduledAt, position: agendaItems.position })
      .from(deliberations)
      .innerJoin(bodyMeetings, eq(bodyMeetings.id, deliberations.meetingId))
      .innerJoin(agendaItems, eq(agendaItems.id, deliberations.agendaItemId))
      .where(where)
      .orderBy(asc(deliberations.number));
    return rows.map(({ d, at, position }) => deliberationOf(d, at, position));
  }

  private async row(tx: TenantTransaction, id: string): Promise<Row> {
    const [row] = await tx.select().from(deliberations).where(eq(deliberations.id, id));
    if (!row) throw notFound('deliberation_not_found', 'Delibera inesistente.');
    return row;
  }
}

function deliberationOf(d: Row, at: Date, position: number): Deliberation {
  const meetingDate = todayInItaly(at);
  return {
    id: d.id,
    bodyId: d.bodyId,
    schoolYearId: d.schoolYearId,
    meetingId: d.meetingId,
    meetingDate,
    agendaItemId: d.agendaItemId,
    agendaPosition: position,
    number: d.number,
    reference: deliberationReference(d.number, meetingDate),
    title: d.title,
    text: d.text,
    membersCount: d.membersCount,
    presentCount: d.presentCount,
    votesFor: d.votesFor,
    votesAgainst: d.votesAgainst,
    abstentions: d.abstentions,
    voting: d.voting,
    blankBallots: d.blankBallots,
    invalidBallots: d.invalidBallots,
    chairVote: d.chairVote,
    decidedByChair: d.decidedByChair,
    outcome: d.outcome,
    links: [],
    cancellation: cancellationOf(d),
  };
}

/**
 * The deliberations of the bodies the school opens to the staff (by default the teachers' board
 * and the councils, `/school/deliberation-settings`) are read by the staff; those of other bodies
 * (a class council, a GLO) by its members and the administration.
 */
async function requireRegisterAccess(
  tx: TenantTransaction,
  ctx: SchoolContext,
  body: typeof collegialBodies.$inferSelect,
) {
  if (isAdmin(ctx)) return;
  if (hasAnyRole(ctx, STAFF_ROLES) && isPublicRegister(body.kind, await publicRegisterKindsOf(tx)))
    return;
  const members = await membersOf(tx, body);
  if (!members.some((m) => m.userId === ctx.userId))
    throw forbidden('not_a_member', 'Vedono le delibere i componenti dell’organo e la segreteria.');
}
