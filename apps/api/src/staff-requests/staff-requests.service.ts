import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  DecideStaffRequest,
  LeaveBalance,
  LeaveBalanceQuery,
  RecordPaperDecision,
  RecordPaperStaffRequest,
  RecordStaffContract,
  StaffDecreeIssued,
  StaffRequest,
  StaffRequestDecision,
  SubmitStaffRequest,
  SubmittedStaffRequest,
} from '@registro/contracts';
import {
  campuses,
  communicationRecipients,
  communications,
  hourBankEntries,
  memberships,
  principalDelegations,
  protocolEntries,
  schools,
  schoolYears,
  staffAbsences,
  staffContracts,
  staffDecrees,
  staffRequests,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  absenceKindOf,
  checkStaffRequest,
  checkStaffRequestDecision,
  checkStaffRequestSubmission,
  isEligibleDelegate,
  issuedByOffice,
  leaveBalance,
  lessonDays,
  needsApproval,
  newId,
  type PastAbsence,
  type PrincipalDelegation,
  personalLeaveRules,
  type Role,
  rolesWith,
  STAFF_REQUEST_CLASS_CODE,
  type StaffAbsenceRules,
  type StaffApplicantGroup,
  type StaffContract,
  type StaffDecisionGround,
  type StaffLeaveRules,
  type StaffRequestChannelRefusal,
  type StaffRequestDeciderRole,
  type StaffRequestRefusal,
  schoolYearBounds,
  staffAbsenceCounts,
  staffAbsenceEffects,
  staffApplicantGroup,
  staffDecisionGround,
  staffDecisionSubject,
  staffDecisionSubjectOnDelegation,
  staffDecreeSubject,
  staffDecreeText,
  staffRequestDecider,
  staffRequestNotifiedRoles,
  staffRequestSubject,
  staffRequestSubmittedOn,
} from '@registro/domain';
import { and, desc, eq, gte, inArray, isNull, lte, ne, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { lessonCalendar } from '../calendar/school-calendar';
import { hasCapability, todayInItaly } from '../common/access';
import { type ActionRecord, SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { notify } from '../common/notify';
import { STORAGE } from '../common/tokens';
import { delegationOf, rolesBetween } from '../principal-delegations/in-force';
import { registerProtocolEntry } from '../protocol/register';
import { titolarioClass } from '../protocol/titolario';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import {
  delegationPolicyOf,
  staffAbsenceRulesOf,
  staffCertificatePolicyOf,
  staffDeciderPolicyOf,
  staffLeaveRulesOf,
  staffRequestChannelPolicyOf,
} from '../school-settings/criteria';
import { fileForStaff } from '../staff-records/personal-file';
import type { FileStorage } from '../storage/storage';
import { decisionGroundOf } from './decider';
import { staffDecreePdf } from './decree-pdf';

const REFUSALS: Record<StaffRequestRefusal, string> = {
  dates_out_of_order: 'La fine non può precedere l’inizio.',
  slots_invalid: 'Le ore si indicano solo per un giorno, dalla prima all’ultima.',
  slots_required: 'Un permesso breve indica le ore del giorno.',
  minutes_required: 'Un permesso breve indica i minuti da recuperare.',
  minutes_not_allowed: 'I minuti si indicano solo per un permesso breve.',
  notice_too_short: 'La domanda non rispetta il preavviso.',
  short_permit_too_long: 'Il permesso breve supera la durata massima.',
  holiday_days_exceeded: 'I giorni di ferie dell’anno scolastico sono esauriti.',
  personal_days_exceeded: 'I giorni di permesso per motivi personali sono esauriti.',
  law_104_days_exceeded: 'I giorni di permesso della L. 104/1992 del mese sono esauriti.',
  short_permit_minutes_exceeded: 'Le ore di permesso breve dell’anno scolastico sono esaurite.',
  holiday_lesson_days_exceeded:
    'Durante le lezioni un docente può prendere al massimo sei giorni di ferie nell’anno (CCNL, art. 13, c. 9).',
};
/** The school's choice between paper and register (HYB-9), for submissions and decisions. */
const SUBMISSION_REFUSALS: Record<StaffRequestChannelRefusal, string> = {
  register_not_used:
    'La scuola riceve le domande solo su carta: consegna il modulo firmato in segreteria.',
  paper_not_used:
    'La scuola riceve le domande solo nel registro: chi la chiede la presenta dal proprio accesso.',
  date_in_future: 'La data di presentazione non può essere dopo oggi.',
  decided_before_submission: 'La decisione non può precedere la presentazione.',
};
const DECISION_REFUSALS: Record<StaffRequestChannelRefusal, string> = {
  register_not_used:
    'La scuola decide le domande solo su carta: la segreteria registra la decisione firmata.',
  paper_not_used: 'La scuola decide le domande solo nel registro.',
  date_in_future: 'La data della decisione non può essere dopo oggi.',
  decided_before_submission: 'La decisione non può precedere la presentazione della domanda.',
};

const SHAPE_REFUSALS: readonly StaffRequestRefusal[] = [
  'dates_out_of_order',
  'slots_invalid',
  'slots_required',
  'minutes_required',
  'minutes_not_allowed',
];

type Row = typeof staffRequests.$inferSelect;

/**
 * The personnel desk (sportello): a member of staff submits a request, registered at once in the
 * incoming protocol; who the school chose (principal, vicario or DSGA) decides it once,
 * with an outgoing protocol entry, and the approval becomes the staff absence of the cover
 * dashboard (and minutes owed in the hour bank, for a short permit). An illness notice or a
 * strike needs no approval: the absence is recorded with the submission. The kind and every
 * detail stay out of the audit log, which only keeps dates, status and protocol number.
 */
@Injectable()
export class StaffRequestsService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(STORAGE) private readonly storage: FileStorage,
  ) {}

  submit(ctx: SchoolContext, input: SubmitStaffRequest): Promise<SubmittedStaffRequest> {
    if (!hasCapability(ctx, 'staff.member'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    return this.actions.write(ctx, async (tx) => {
      const channels = await staffRequestChannelPolicyOf(tx);
      const allowed = checkStaffRequestSubmission(channels.submission, 'register', todayInItaly());
      if (!allowed.ok) throw unprocessable(allowed.reason, SUBMISSION_REFUSALS[allowed.reason]);
      return this.file(tx, ctx, { applicantId: ctx.userId, roles: ctx.roles }, input, null);
    });
  }

  /**
   * A request handed in on the paper form at the office (HYB-9): recorded for the applicant by who
   * handles personnel matters, with the day it was handed in, which counts for the notice. Then it
   * is protocolled, notified and decided as the others; the applicant finds it among theirs.
   */
  recordPaper(ctx: SchoolContext, input: RecordPaperStaffRequest): Promise<SubmittedStaffRequest> {
    if (!hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    if (input.applicantId === ctx.userId)
      throw forbidden(
        'own_request',
        'La propria domanda si presenta dal proprio accesso o la registra un collega.',
      );
    const { applicantId, submittedOn, ...request } = input;
    return this.actions.write(ctx, async (tx) => {
      const today = todayInItaly();
      const channels = await staffRequestChannelPolicyOf(tx);
      const allowed = checkStaffRequestSubmission(channels.submission, 'paper', today, submittedOn);
      if (!allowed.ok) throw unprocessable(allowed.reason, SUBMISSION_REFUSALS[allowed.reason]);
      // The applicant's roles from the day the form was handed in: a fixed term may have ended.
      const staffRoles = rolesWith('staff.member');
      const roles = (await rolesBetween(tx, applicantId, submittedOn, today)).filter((r) =>
        staffRoles.includes(r),
      );
      if (roles.length === 0)
        throw notFound('member_not_found', 'Persona non del personale della scuola.');
      return this.file(tx, ctx, { applicantId, roles }, request, {
        submittedOn,
        recordedBy: ctx.userId,
      });
    });
  }

  /**
   * Files a request of the applicant: checked against the CCNL limits on the day it was submitted,
   * protocolled, recorded at once if it needs no approval, notified to who decides.
   */
  private async file(
    tx: TenantTransaction,
    ctx: SchoolContext,
    applicant: { applicantId: string; roles: Role[] },
    input: SubmitStaffRequest,
    paper: { submittedOn: string; recordedBy: string } | null,
  ): Promise<{ result: SubmittedStaffRequest; record: ActionRecord }> {
    const id = newId('staffRequest');
    const { applicantId, roles } = applicant;
    // Who decides is the school's choice, fixed on the request when it is submitted (CONF-1).
    const policy = await staffDeciderPolicyOf(tx);
    // A certificate is issued by the office, nobody decides it: the principal asks for one too,
    // and the stored decider is a placeholder that `decide` never reads (PERS-11).
    const deciderRole = issuedByOffice(input.kind)
      ? 'principal'
      : staffRequestDecider(roles, policy);
    if (!deciderRole)
      throw unprocessable(
        'principal_request',
        'Le assenze del dirigente scolastico non si decidono nella scuola.',
      );
    const draft = {
      kind: input.kind,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      fromSlot: input.fromSlot ?? null,
      toSlot: input.toSlot ?? null,
      minutes: input.minutes ?? null,
    };
    // One request of a person at a time: the limits (holidays, L. 104 days) are read and
    // checked under the lock, so two submissions at once cannot both fit under them.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`staff_requests:${applicantId}`}))`,
    );
    const earlier = await tx
      .select({
        kind: staffRequests.kind,
        startsOn: staffRequests.startsOn,
        endsOn: staffRequests.endsOn,
        minutes: staffRequests.minutes,
      })
      .from(staffRequests)
      .where(
        and(
          eq(staffRequests.applicantId, applicantId),
          eq(staffRequests.kind, input.kind),
          inArray(staffRequests.status, ['pending', 'approved']),
          isNull(staffRequests.cancelledAt),
        ),
      );
    // The limits of this person: seniority, part time and weekly hours (PERS-4), the ferie
    // lost to the absences that reduce them (PERS-12).
    const { rules } = await personRules(tx, applicantId, input.startsOn);
    const isTeacher = roles.some((r) => r === 'teacher' || r === 'class_coordinator');
    const teacherLessonDays =
      input.kind === 'holiday' && isTeacher
        ? await schoolLessonDays(tx, input.startsOn)
        : undefined;
    // On paper the notice runs from the day the form was handed in (HYB-9).
    const submittedOn = paper?.submittedOn ?? todayInItaly();
    const check = checkStaffRequest(draft, earlier, submittedOn, rules, teacherLessonDays);
    if (!check.ok)
      throw (SHAPE_REFUSALS.includes(check.reason) ? badRequest : unprocessable)(
        check.reason,
        REFUSALS[check.reason],
      );
    if (input.communicationId)
      await this.requireStrikeCircular(tx, applicantId, input.communicationId);

    // A request of a certificate is filed where the school files the certificates (PERS-11).
    const byOffice = issuedByOffice(input.kind);
    const classId = byOffice
      ? await titolarioClass(
          tx,
          ctx,
          (await staffCertificatePolicyOf(tx)).classCode,
          'Certificati del personale',
        )
      : await titolarioClass(tx, ctx, STAFF_REQUEST_CLASS_CODE, 'Assenze del personale');
    const name = await displayName(tx, applicantId);
    const protocol = await registerProtocolEntry(tx, ctx, {
      direction: 'incoming',
      correspondent: name,
      subject: staffRequestSubject(input.kind, input.startsOn, input.endsOn),
      classId,
      // A request of the personnel is about one person: reserved to who decides and the applicant
      // (named, when the office records it from paper).
      reserved: true,
      reservedFor: paper ? [applicantId] : [],
    });
    await fileForStaff(tx, ctx, applicantId, protocol.id);
    const recorded = !needsApproval(input.kind);
    const staffAbsenceId = recorded
      ? await insertAbsence(tx, ctx, { ...draft, applicantId })
      : null;
    await tx.insert(staffRequests).values({
      id,
      schoolId: ctx.schoolId,
      applicantId,
      ...draft,
      reason: input.reason ?? null,
      certificateProtocol: input.certificateProtocol ?? null,
      communicationId: input.communicationId ?? null,
      deciderRole,
      status: recorded ? 'recorded' : 'pending',
      protocolEntryId: protocol.id,
      staffAbsenceId,
      channel: paper ? 'paper' : 'register',
      submittedOn: paper?.submittedOn ?? null,
      recordedBy: paper?.recordedBy ?? null,
    });
    // Who decides hears of it (an illness or a strike too, for the cover): the id only, never
    // the kind, which can reveal health or a strike (PERS-1). Recorded from paper, the applicant
    // hears of it too.
    await notify(tx, ctx.userId, ctx.schoolId, {
      kind: 'staff_request',
      targetId: id,
      userIds: [
        // A request of a certificate goes to the office of the personnel, who issues it.
        ...(byOffice
          ? await holdersOf(tx, rolesWith('staff.admin'))
          : [
              ...(await holdersOf(tx, staffRequestNotifiedRoles(deciderRole, policy))),
              ...(deciderRole === 'principal' && staffApplicantGroup(roles) === 'teachers'
                ? await delegatesInForce(tx)
                : []),
            ]),
        ...(paper ? [applicantId] : []),
      ],
    });
    const result: SubmittedStaffRequest = {
      id,
      status: recorded ? 'recorded' : 'pending',
      protocolSignature: protocol.signature,
      staffAbsenceId,
    };
    const dates = { startsOn: input.startsOn, endsOn: input.endsOn, protocol: protocol.signature };
    // The kind can reveal health or a strike: it stays out of the audit log.
    return {
      result,
      record: paper
        ? {
            action: 'staff_request.record_paper',
            targetId: id,
            details: { ...dates, applicantId, submittedOn: paper.submittedOn, channel: 'paper' },
          }
        : { action: 'staff_request.submit', targetId: id, details: dates },
    };
  }

  /** The contract of a member of the personnel as it matters for leave, from a date on. */
  recordContract(ctx: SchoolContext, input: RecordStaffContract): Promise<CreatedResponse> {
    if (!hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    const id = newId('staffContract');
    return this.actions.write(ctx, async (tx) => {
      const [member] = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, input.userId),
            inArray(memberships.role, [...rolesWith('staff.member')]),
          ),
        )
        .limit(1);
      if (!member) throw notFound('member_not_found', 'Persona non del personale della scuola.');
      if (input.serviceEndOn && input.serviceStartOn && input.serviceEndOn < input.serviceStartOn)
        throw badRequest(
          'dates_out_of_order',
          'La cessazione viene prima della presa di servizio.',
        );
      if (input.campusId) {
        const [campus] = await tx
          .select({ id: campuses.id })
          .from(campuses)
          .where(eq(campuses.id, input.campusId));
        if (!campus) throw notFound('campus_not_found', 'Plesso inesistente.');
      }
      await tx.insert(staffContracts).values({
        id,
        schoolId: ctx.schoolId,
        userId: input.userId,
        validFrom: input.validFrom,
        serviceStartOn: input.serviceStartOn ?? null,
        weeklyMinutes: input.weeklyMinutes ?? null,
        partTimePercent: input.partTimePercent,
        qualification: input.qualification ?? null,
        employmentKind: input.employmentKind ?? null,
        competitionClass: input.competitionClass ?? null,
        campusId: input.campusId ?? null,
        serviceEndOn: input.serviceEndOn ?? null,
        endReason: input.endReason ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'staff_contract.record', targetId: id, details: input },
      };
    });
  }

  /** Ferie, personal days and short permits still available to a person in a school year. */
  balance(ctx: SchoolContext, query: LeaveBalanceQuery): Promise<LeaveBalance> {
    const userId = query.userId ?? ctx.userId;
    if (userId !== ctx.userId && !hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    if (userId === ctx.userId && !hasCapability(ctx, 'staff.member'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    const on = query.date ?? todayInItaly();
    return this.actions.read(ctx, async (tx) => {
      const { rules, counts } = await personRules(tx, userId, on);
      const earlier = await tx
        .select({
          kind: staffRequests.kind,
          startsOn: staffRequests.startsOn,
          endsOn: staffRequests.endsOn,
          minutes: staffRequests.minutes,
        })
        .from(staffRequests)
        .where(
          and(
            eq(staffRequests.applicantId, userId),
            inArray(staffRequests.status, ['pending', 'approved']),
            isNull(staffRequests.cancelledAt),
          ),
        );
      const left = leaveBalance(rules, earlier, on);
      return {
        userId,
        schoolYear: schoolYearBounds(on),
        holidayDays: { allowed: rules.holidayDaysPerYear, remaining: left.holidayDays },
        personalDays: { allowed: rules.personalDaysPerYear, remaining: left.personalDays },
        shortPermitMinutes: {
          allowed: rules.shortPermitMinutesPerYear,
          remaining: left.shortPermitMinutes,
        },
        absences: {
          employmentGroup: counts.employmentGroup,
          illness: counts.illness,
          illnessDaysByPay: counts.illnessDaysByPay,
          firstDaysWithheld: counts.firstDaysWithheld,
          unpaidDays: counts.unpaidDays,
          holidayReductionDays: counts.holidayReductionDays,
          seniorityReductionDays: counts.seniorityReductionDays,
        },
      };
    });
  }

  decide(ctx: SchoolContext, id: string, input: DecideStaffRequest): Promise<StaffRequestDecision> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.request(tx, id);
      if (issuedByOffice(row.kind))
        throw unprocessable(
          'issued_by_office',
          'Una richiesta di certificato la evade la segreteria rilasciando il certificato.',
        );
      const today = todayInItaly();
      // A dated delegation of the principal counts on the day of the decision (PERS-5).
      const { ground, delegation } = await decisionGroundOf(tx, ctx, row, today);
      if (!ground)
        throw forbidden('not_your_decision', NOT_YOUR_DECISION[row.deciderRole] ?? NOT_YOURS);
      if (row.applicantId === ctx.userId)
        throw forbidden('own_request', 'Non si decide una propria domanda.');
      requireOpen(row);
      const channels = await staffRequestChannelPolicyOf(tx);
      const allowed = checkStaffRequestDecision(channels.decision, 'register', today);
      if (!allowed.ok) throw unprocessable(allowed.reason, DECISION_REFUSALS[allowed.reason]);
      return this.settle(tx, ctx, row, input, { deciderId: ctx.userId, ground, delegation }, null);
    });
  }

  /**
   * A decision written on the paper form (HYB-9), recorded by who handles personnel matters: who
   * decided must hold the power on the day written on it (the school's choice, a delegation in
   * force that day), as in the register. Protocolled, it becomes the absence as the others.
   */
  recordPaperDecision(
    ctx: SchoolContext,
    id: string,
    input: RecordPaperDecision,
  ): Promise<StaffRequestDecision> {
    if (!hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    const { deciderId, decidedOn, ...decision } = input;
    return this.actions.write(ctx, async (tx) => {
      const row = await this.request(tx, id);
      if (issuedByOffice(row.kind))
        throw unprocessable(
          'issued_by_office',
          'Una richiesta di certificato la evade la segreteria rilasciando il certificato.',
        );
      if (row.applicantId === ctx.userId || row.applicantId === deciderId)
        throw forbidden('own_request', 'Non si decide né si registra una propria domanda.');
      requireOpen(row);
      const channels = await staffRequestChannelPolicyOf(tx);
      const allowed = checkStaffRequestDecision(channels.decision, 'paper', todayInItaly(), {
        decidedOn,
        submittedOn: submittedOnOf(row),
      });
      if (!allowed.ok) throw unprocessable(allowed.reason, DECISION_REFUSALS[allowed.reason]);
      // Who signed the form, with the roles and the delegation they had on that day.
      const roles = await rolesBetween(tx, deciderId, decidedOn, decidedOn);
      const decider: SchoolContext = {
        ...ctx,
        userId: deciderId as SchoolContext['userId'],
        roles,
        effectiveRoles: roles,
      };
      const { ground, delegation } = await decisionGroundOf(tx, decider, row, decidedOn);
      if (!ground)
        throw unprocessable(
          'not_the_decider',
          `La persona indicata non decideva questa domanda il ${decidedOn}. ${NOT_YOUR_DECISION[row.deciderRole] ?? NOT_YOURS}`,
        );
      return this.settle(tx, ctx, row, decision, { deciderId, ground, delegation }, { decidedOn });
    });
  }

  /**
   * The decision, from the register or from paper: an outgoing protocol entry, the staff absence
   * (and the minutes owed of a short permit), the applicant told.
   */
  private async settle(
    tx: TenantTransaction,
    ctx: SchoolContext,
    row: Row,
    input: DecideStaffRequest,
    by: {
      deciderId: string;
      ground: StaffDecisionGround;
      delegation: PrincipalDelegation | null;
    },
    paper: { decidedOn: string } | null,
  ): Promise<{ result: StaffRequestDecision; record: ActionRecord }> {
    const { id } = row;
    const { ground, delegation } = by;
    const delegationId = ground === 'delegation' ? (delegation?.id ?? null) : null;
    const approved = input.status === 'approved';
    const [incoming] = await tx
      .select({
        number: protocolEntries.number,
        year: protocolEntries.year,
        classId: protocolEntries.classId,
      })
      .from(protocolEntries)
      .where(eq(protocolEntries.id, row.protocolEntryId));
    if (!incoming) throw notFound('protocol_entry_not_found', 'Registrazione inesistente.');
    const subject = staffDecisionSubject(
      approved,
      `${String(incoming.number).padStart(7, '0')}/${incoming.year}`,
    );
    const protocol = await registerProtocolEntry(tx, ctx, {
      direction: 'outgoing',
      correspondent: await displayName(tx, row.applicantId),
      // Signed by the vicario, the act says on whose behalf (per delega del dirigente).
      subject:
        ground === 'own'
          ? subject
          : staffDecisionSubjectOnDelegation(subject, delegation?.protocolSignature ?? null),
      classId: incoming.classId,
      reserved: true,
      reservedFor: [row.applicantId],
    });
    await fileForStaff(tx, ctx, row.applicantId, protocol.id);
    const staffAbsenceId = approved ? await insertAbsence(tx, ctx, row) : null;
    let hourBankEntryId: string | null = null;
    if (approved && row.kind === 'short_permit' && row.minutes !== null) {
      hourBankEntryId = newId('hourBankEntry');
      await tx.insert(hourBankEntries).values({
        id: hourBankEntryId,
        schoolId: ctx.schoolId,
        teacherId: row.applicantId,
        date: row.startsOn,
        kind: 'owed',
        minutes: row.minutes,
        note: 'Permesso breve',
        recordedBy: ctx.userId,
      });
    }
    await tx
      .update(staffRequests)
      .set({
        status: input.status,
        decidedBy: by.deciderId,
        decidedAt: new Date(),
        decisionReason: input.reason ?? null,
        decisionProtocolEntryId: protocol.id,
        staffAbsenceId,
        hourBankEntryId,
        decisionGround: ground,
        decisionDelegationId: delegationId,
        decisionChannel: paper ? 'paper' : 'register',
        decidedOn: paper?.decidedOn ?? null,
        decisionRecordedBy: paper ? ctx.userId : null,
      })
      .where(eq(staffRequests.id, id));
    // The school may want the decree with the approval (PERS-12); otherwise the office issues it.
    const absenceRules = await staffAbsenceRulesOf(tx);
    const decree =
      approved && absenceRules.decreeOnApproval
        ? await this.writeDecree(
            tx,
            ctx,
            { ...row, status: 'approved', decisionProtocolEntryId: protocol.id },
            absenceRules,
          )
        : null;
    // The applicant hears it was decided: the id only, the outcome is behind the login.
    await notify(tx, ctx.userId, ctx.schoolId, {
      kind: 'staff_request',
      targetId: id,
      userIds: [row.applicantId],
    });
    const details = {
      status: input.status,
      protocol: protocol.signature,
      ground,
      ...(ground === 'own' ? {} : { onBehalf: 'per delega', delegationId }),
      ...(decree ? { decree: decree.protocolSignature, sha256: decree.sha256 } : {}),
    };
    return {
      result: {
        id,
        status: input.status,
        protocolSignature: protocol.signature,
        staffAbsenceId,
        hourBankEntryId,
        decidedBy: by.deciderId,
        decisionGround: ground,
        decisionDelegationId: delegationId,
      },
      record: paper
        ? {
            action: 'staff_request.record_paper_decision',
            targetId: id,
            details: {
              ...details,
              channel: 'paper',
              decidedBy: by.deciderId,
              decidedOn: paper.decidedOn,
            },
          }
        : { action: 'staff_request.decide', targetId: id, details },
    };
  }

  /**
   * The decree of an approved or recorded absence (PERS-12), issued by who handles personnel
   * matters: the PDF stored, registered in the outgoing protocol reserved to the applicant with
   * its SHA-256, and filed in the personal file. Once per request.
   */
  issueDecree(ctx: SchoolContext, id: string): Promise<StaffDecreeIssued> {
    if (!hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    return this.actions.write(ctx, async (tx) => {
      const row = await this.request(tx, id);
      const decree = await this.writeDecree(tx, ctx, row, await staffAbsenceRulesOf(tx));
      return {
        result: decree,
        record: {
          action: 'staff_request.decree',
          targetId: id,
          details: { protocol: decree.protocolSignature, sha256: decree.sha256 },
        },
      };
    });
  }

  /** The approved and recorded absences still without a decree, for the office. */
  decreesToIssue(ctx: SchoolContext): Promise<StaffRequest[]> {
    if (!hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    return this.actions.read(ctx, (tx) =>
      this.rows(
        tx,
        and(
          inArray(staffRequests.status, ['approved', 'recorded']),
          isNull(staffDecrees.id),
          isNull(staffRequests.cancelledAt),
          // An answered request of a certificate (PERS-11) is no absence.
          ne(staffRequests.kind, 'certificate'),
        ),
      ),
    );
  }

  /** The PDF of the decree, for the applicant and who handles personnel matters. */
  async decreePdf(ctx: SchoolContext, id: string): Promise<Buffer> {
    const decree = await this.actions.write(ctx, async (tx) => {
      const row = await this.request(tx, id);
      if (row.applicantId !== ctx.userId && !hasCapability(ctx, 'staff.admin'))
        throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
      const [found] = await tx
        .select()
        .from(staffDecrees)
        .where(eq(staffDecrees.staffRequestId, id));
      if (!found) throw notFound('decree_not_found', 'Il decreto non è ancora stato emesso.');
      // Reading a reserved act about a person is recorded, as an attachment download.
      return {
        result: found,
        record: { action: 'staff_request.decree_read', targetId: id, details: {} },
      };
    });
    return this.storage.get(decree.storageKey);
  }

  /**
   * Writes the decree of `row` inside the transaction: the text of the domain from the
   * absences of the person, the PDF in the storage, the protocol entry and the personal file.
   */
  private async writeDecree(
    tx: TenantTransaction,
    ctx: SchoolContext,
    row: Row,
    rules: StaffAbsenceRules,
  ): Promise<StaffDecreeIssued> {
    if (
      row.cancelledAt ||
      issuedByOffice(row.kind) ||
      (row.status !== 'approved' && row.status !== 'recorded')
    )
      throw unprocessable(
        'not_an_absence',
        'Il decreto si emette per un’assenza accolta o comunicata.',
      );
    // One decree per request, also when two people issue it at once.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`staff_decrees:${row.id}`}))`);
    const [already] = await tx
      .select({ id: staffDecrees.id })
      .from(staffDecrees)
      .where(eq(staffDecrees.staffRequestId, row.id));
    if (already) throw unprocessable('decree_already_issued', 'Il decreto è già stato emesso.');
    const [school] = await tx
      .select({ name: schools.name, ministryCode: schools.ministryCode })
      .from(schools);
    const entryOf = async (entryId: string | null) => {
      if (!entryId) return null;
      const [entry] = await tx
        .select({
          number: protocolEntries.number,
          year: protocolEntries.year,
          classId: protocolEntries.classId,
        })
        .from(protocolEntries)
        .where(eq(protocolEntries.id, entryId));
      return entry
        ? { signature: `${String(entry.number).padStart(7, '0')}/${entry.year}`, ...entry }
        : null;
    };
    const incoming = await entryOf(row.protocolEntryId);
    if (!incoming) throw notFound('protocol_entry_not_found', 'Registrazione inesistente.');
    const contract = await contractOf(tx, row.applicantId, row.startsOn);
    const history = await pastAbsencesOf(tx, row.applicantId);
    const effects = staffAbsenceEffects(rules, contract?.employmentKind, history, row);
    const today = todayInItaly();
    const applicantName = await displayName(tx, row.applicantId);
    const text = staffDecreeText({
      schoolName: school?.name ?? '',
      applicantName,
      kind: row.kind,
      startsOn: row.startsOn,
      endsOn: row.endsOn,
      fromSlot: row.fromSlot,
      toSlot: row.toSlot,
      minutes: row.minutes,
      requestSignature: incoming.signature,
      requestDate: submittedOnOf(row),
      approvalSignature: (await entryOf(row.decisionProtocolEntryId))?.signature ?? null,
      preamble: rules.decreePreamble,
      effects,
      date: today,
    });
    const body = Buffer.from(
      await staffDecreePdf(
        { name: school?.name ?? '', ministryCode: school?.ministryCode ?? null },
        text,
        today,
      ),
    );
    const sha256 = createHash('sha256').update(body).digest('hex');
    const id = newId('staffDecree');
    const storageKey = `${ctx.schoolId}/${id}`;
    // Written once under a new key: if the transaction fails the file stays unreferenced.
    await this.storage.put(storageKey, body, 'application/pdf');
    const protocol = await registerProtocolEntry(tx, ctx, {
      direction: 'outgoing',
      correspondent: applicantName,
      subject: staffDecreeSubject(incoming.signature),
      classId: incoming.classId,
      documentSha256: sha256,
      reserved: true,
      reservedFor: [row.applicantId],
    });
    await fileForStaff(tx, ctx, row.applicantId, protocol.id);
    await tx.insert(staffDecrees).values({
      id,
      schoolId: ctx.schoolId,
      staffRequestId: row.id,
      protocolEntryId: protocol.id,
      sizeBytes: body.length,
      sha256,
      storageKey,
      issuedBy: ctx.userId,
    });
    // The applicant hears of the decree: the id of the request only.
    await notify(tx, ctx.userId, ctx.schoolId, {
      kind: 'staff_request',
      targetId: row.id,
      userIds: [row.applicantId],
    });
    return { id, staffRequestId: row.id, protocolSignature: protocol.signature, sha256 };
  }

  /**
   * The office cancels a request it recorded from paper, while it waits for the decision (HYB-9):
   * a wrong form, a person who took it back at the desk. It stays protocolled, marked cancelled.
   */
  cancelPaper(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    if (!hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    return this.actions.write(ctx, async (tx) => {
      const row = await this.request(tx, id);
      if (row.channel !== 'paper')
        throw unprocessable(
          'not_on_paper',
          'La domanda è stata presentata nel registro: la ritira chi l’ha presentata.',
        );
      requireOpen(row);
      await tx
        .update(staffRequests)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffRequests.id, id));
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'staff_request',
        targetId: id,
        userIds: [row.applicantId],
      });
      return {
        result: { id },
        record: {
          action: 'staff_request.cancel_paper',
          targetId: id,
          details: { channel: 'paper' },
        },
      };
    });
  }

  /**
   * The requests the office handles on paper (HYB-9), newest first: those recorded from paper and,
   * when the school decides on the signed form, those submitted in the register still waiting for
   * the decision, so the office can record it.
   */
  onPaper(ctx: SchoolContext): Promise<StaffRequest[]> {
    if (!hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    return this.actions.read(ctx, async (tx) => {
      const onPaper = eq(staffRequests.channel, 'paper');
      const { decision } = await staffRequestChannelPolicyOf(tx);
      if (decision === 'register') return this.rows(tx, onPaper);
      return this.rows(
        tx,
        or(
          onPaper,
          and(
            eq(staffRequests.status, 'pending'),
            isNull(staffRequests.cancelledAt),
            ne(staffRequests.applicantId, ctx.userId),
            // The requests of certificates are issued by the office, not decided (PERS-11).
            ne(staffRequests.kind, 'certificate'),
          ),
        ),
      );
    });
  }

  /** The applicant withdraws a request still waiting for the decision. */
  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.request(tx, id);
      if (row.applicantId !== ctx.userId)
        throw forbidden('not_your_request', 'Ritira la domanda chi l’ha presentata.');
      if (row.cancelledAt) throw unprocessable('request_withdrawn', 'La domanda è già ritirata.');
      if (row.status !== 'pending')
        throw unprocessable('already_decided', 'La domanda è già stata decisa.');
      await tx
        .update(staffRequests)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffRequests.id, id));
      return {
        result: { id },
        record: { action: 'staff_request.withdraw', targetId: id, details: {} },
      };
    });
  }

  /** The applicant's own requests, newest first. */
  mine(ctx: SchoolContext): Promise<StaffRequest[]> {
    return this.actions.read(ctx, (tx) => this.rows(tx, eq(staffRequests.applicantId, ctx.userId)));
  }

  /** The pending requests this person decides: the principal's, the vicario's or the DSGA's. */
  toDecide(ctx: SchoolContext): Promise<StaffRequest[]> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const delegation = await delegationOf(tx, ctx, 'staff_requests.decide_teachers', today);
      const decider = { roles: ctx.effectiveRoles, delegated: delegation !== null };
      // The teachers' requests are the widest a person may decide: a role that cannot decide
      // those cannot decide any request waiting for it.
      const roles = DECIDER_ROLES.filter((role) =>
        staffDecisionGround({ deciderRole: role, applicantGroup: 'teachers' }, decider),
      );
      if (roles.length === 0)
        throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
      const rows = await this.rows(
        tx,
        and(
          inArray(staffRequests.deciderRole, roles),
          eq(staffRequests.status, 'pending'),
          isNull(staffRequests.cancelledAt),
          ne(staffRequests.applicantId, ctx.userId),
          // The requests of certificates wait for the office, not for who decides (PERS-11).
          ne(staffRequests.kind, 'certificate'),
        ),
      );
      // On a dated delegation the requests waiting for the principal are the delegate's only
      // when they are the teachers' (not the DSGA's, nor the ATA's the school sends there).
      const groups = new Map<string, StaffApplicantGroup>();
      const mine: StaffRequest[] = [];
      for (const r of rows) {
        // Decided by the role itself, whoever applied: no need to look at the applicant.
        if (staffDecisionGround({ deciderRole: r.deciderRole, applicantGroup: 'ata' }, decider)) {
          mine.push(r);
          continue;
        }
        if (!groups.has(r.applicantId))
          groups.set(
            r.applicantId,
            staffApplicantGroup(await rolesBetween(tx, r.applicantId, today, today)),
          );
        const applicantGroup = groups.get(r.applicantId) ?? 'teachers';
        if (staffDecisionGround({ deciderRole: r.deciderRole, applicantGroup }, decider))
          mine.push(r);
      }
      return mine;
    });
  }

  private async request(tx: TenantTransaction, id: string): Promise<Row> {
    const [row] = await tx.select().from(staffRequests).where(eq(staffRequests.id, id));
    if (!row) throw notFound('staff_request_not_found', 'Domanda inesistente.');
    return row;
  }

  /** A strike is linked to a published circular asking for the adhesion, sent to the applicant. */
  private async requireStrikeCircular(
    tx: TenantTransaction,
    applicantId: string,
    communicationId: string,
  ) {
    const [row] = await tx
      .select({ kind: communications.adhesionKind, status: communications.status })
      .from(communications)
      .innerJoin(
        communicationRecipients,
        and(
          eq(communicationRecipients.communicationId, communications.id),
          eq(communicationRecipients.userId, applicantId),
        ),
      )
      .where(and(eq(communications.id, communicationId), isNull(communications.cancelledAt)));
    if (row?.kind !== 'strike' || row.status !== 'published')
      throw unprocessable(
        'not_a_strike_circular',
        'La circolare non chiede l’adesione a uno sciopero o non ti è stata inviata.',
      );
  }

  private async rows(tx: TenantTransaction, where: SQL | undefined): Promise<StaffRequest[]> {
    const incoming = alias(protocolEntries, 'incoming');
    const outgoing = alias(protocolEntries, 'outgoing');
    const decreeEntry = alias(protocolEntries, 'decree_entry');
    const rows = await tx
      .select({
        r: staffRequests,
        applicantName: users.displayName,
        inNumber: incoming.number,
        inYear: incoming.year,
        outNumber: outgoing.number,
        outYear: outgoing.year,
        decreeId: staffDecrees.id,
        decreeNumber: decreeEntry.number,
        decreeYear: decreeEntry.year,
      })
      .from(staffRequests)
      .innerJoin(users, eq(users.id, staffRequests.applicantId))
      .innerJoin(incoming, eq(incoming.id, staffRequests.protocolEntryId))
      .leftJoin(outgoing, eq(outgoing.id, staffRequests.decisionProtocolEntryId))
      .leftJoin(staffDecrees, eq(staffDecrees.staffRequestId, staffRequests.id))
      .leftJoin(decreeEntry, eq(decreeEntry.id, staffDecrees.protocolEntryId))
      .where(where)
      .orderBy(desc(staffRequests.createdAt));
    const signature = (n: number, y: number) => `${String(n).padStart(7, '0')}/${y}`;
    return rows.map(({ r, applicantName, inNumber, inYear, outNumber, outYear, ...decree }) => ({
      id: r.id,
      applicantId: r.applicantId,
      applicantName,
      kind: r.kind,
      startsOn: r.startsOn,
      endsOn: r.endsOn,
      fromSlot: r.fromSlot,
      toSlot: r.toSlot,
      minutes: r.minutes,
      reason: r.reason,
      certificateProtocol: r.certificateProtocol,
      communicationId: r.communicationId,
      deciderRole: DECIDER_ROLES.find((role) => role === r.deciderRole) ?? 'principal',
      status: r.status,
      protocolSignature: signature(inNumber, inYear),
      submittedAt: r.createdAt.toISOString(),
      decidedBy: r.decidedBy,
      decidedAt: r.decidedAt?.toISOString() ?? null,
      decisionGround: r.decisionGround,
      decisionDelegationId: r.decisionDelegationId,
      decisionReason: r.decisionReason,
      decisionProtocolSignature:
        outNumber !== null && outYear !== null ? signature(outNumber, outYear) : null,
      staffAbsenceId: r.staffAbsenceId,
      hourBankEntryId: r.hourBankEntryId,
      channel: r.channel,
      submittedOn: submittedOnOf(r),
      recordedBy: r.recordedBy,
      decisionChannel: r.decisionChannel,
      decidedOn: r.decidedOn,
      decisionRecordedBy: r.decisionRecordedBy,
      cancellation: cancellationOf(r),
      decreeId: decree.decreeId,
      decreeProtocolSignature:
        decree.decreeNumber !== null && decree.decreeYear !== null
          ? signature(decree.decreeNumber, decree.decreeYear)
          : null,
    }));
  }
}

/** The day a request counts as submitted: handed in on paper, or its day in the register. */
function submittedOnOf(row: Pick<Row, 'channel' | 'submittedOn' | 'createdAt'>): string {
  return staffRequestSubmittedOn(
    { channel: row.channel === 'paper' ? 'paper' : 'register', submittedOn: row.submittedOn },
    todayInItaly(row.createdAt),
  );
}

/** A request still waiting for its decision: not withdrawn, not decided. */
function requireOpen(row: Pick<Row, 'cancelledAt' | 'status'>): void {
  if (row.cancelledAt) throw unprocessable('request_withdrawn', 'La domanda è stata ritirata.');
  if (row.status !== 'pending')
    throw unprocessable('already_decided', 'La domanda è già stata decisa.');
}

const DECIDER_ROLES: readonly StaffRequestDeciderRole[] = ['principal', 'dsga', 'vice_principal'];

const NOT_YOURS = 'Questa domanda la decide un altro.';
const NOT_YOUR_DECISION: Partial<Record<string, string>> = {
  dsga: 'Le domande del personale ATA le decide il DSGA.',
  principal: 'Questa domanda la decide il dirigente scolastico.',
  vice_principal: 'Le domande dei docenti le decide il vicario, su delega del dirigente.',
};

/** The people holding one of these roles in the school today. */
async function holdersOf(tx: TenantTransaction, roles: readonly Role[]): Promise<string[]> {
  if (roles.length === 0) return [];
  // The Italian day, as every other membership lookup: the server's current_date is UTC.
  const today = todayInItaly();
  const rows = await tx
    .selectDistinct({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        inArray(memberships.role, [...roles]),
        or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
      ),
    );
  return rows.map((r) => r.userId);
}

/**
 * The people a dated delegation of the principal in force today lets decide the teachers'
 * requests waiting for the principal (PERS-5): they may decide it, so they hear of it too.
 */
async function delegatesInForce(tx: TenantTransaction): Promise<string[]> {
  const today = todayInItaly();
  const rows = await tx
    .selectDistinct({ delegateId: principalDelegations.delegateId })
    .from(principalDelegations)
    .where(
      and(
        eq(principalDelegations.capability, 'staff_requests.decide_teachers'),
        lte(principalDelegations.startsOn, today),
        gte(principalDelegations.endsOn, today),
        isNull(principalDelegations.cancelledAt),
      ),
    );
  if (rows.length === 0) return [];
  const policy = await delegationPolicyOf(tx);
  const eligible: string[] = [];
  for (const { delegateId } of rows)
    if (isEligibleDelegate(await rolesBetween(tx, delegateId, today, today), policy))
      eligible.push(delegateId);
  return eligible;
}

async function displayName(tx: TenantTransaction, userId: string): Promise<string> {
  const [user] = await tx
    .select({ displayName: users.displayName })
    .from(users)
    .where(eq(users.id, userId));
  return user?.displayName ?? userId;
}

/** The staff absence of the cover dashboard; the kind stays restricted to the administration. */
async function insertAbsence(
  tx: TenantTransaction,
  ctx: SchoolContext,
  request: Pick<Row, 'applicantId' | 'kind' | 'startsOn' | 'endsOn' | 'fromSlot' | 'toSlot'>,
): Promise<string> {
  const id = newId('staffAbsence');
  await tx.insert(staffAbsences).values({
    id,
    schoolId: ctx.schoolId,
    userId: request.applicantId,
    kind: absenceKindOf(request.kind),
    startsOn: request.startsOn,
    endsOn: request.endsOn,
    fromSlot: request.fromSlot,
    toSlot: request.toSlot,
    recordedBy: ctx.userId,
  });
  return id;
}

/** The contract in force on `on` (the latest from that date back), if the office recorded one. */
async function contractOf(
  tx: TenantTransaction,
  userId: string,
  on: string,
): Promise<StaffContract | null> {
  const [row] = await tx
    .select()
    .from(staffContracts)
    .where(
      and(
        eq(staffContracts.userId, userId),
        lte(staffContracts.validFrom, on),
        isNull(staffContracts.cancelledAt),
      ),
    )
    .orderBy(desc(staffContracts.validFrom), desc(staffContracts.createdAt))
    .limit(1);
  if (!row) return null;
  return {
    serviceStartOn: row.serviceStartOn,
    weeklyMinutes: row.weeklyMinutes,
    partTimeRatio: row.partTimePercent / 100,
    employmentKind: row.employmentKind,
  };
}

/** The absences that happened (approved or recorded) of a person, for the counts of PERS-12. */
async function pastAbsencesOf(tx: TenantTransaction, userId: string): Promise<PastAbsence[]> {
  return tx
    .select({
      kind: staffRequests.kind,
      startsOn: staffRequests.startsOn,
      endsOn: staffRequests.endsOn,
    })
    .from(staffRequests)
    .where(
      and(
        eq(staffRequests.applicantId, userId),
        inArray(staffRequests.status, ['approved', 'recorded']),
        isNull(staffRequests.cancelledAt),
        // An answered request of a certificate (PERS-11) is no absence.
        ne(staffRequests.kind, 'certificate'),
      ),
    );
}

/**
 * The limits of one person on `on` (PERS-4: seniority, part time, weekly hours) and the counts of
 * their absences by kind of contract (PERS-12), the ferie lost already taken off the limits.
 */
async function personRules(tx: TenantTransaction, userId: string, on: string) {
  const contract = await contractOf(tx, userId, on);
  const base: StaffLeaveRules = personalLeaveRules(await staffLeaveRulesOf(tx), contract, on);
  const counts = staffAbsenceCounts(
    await staffAbsenceRulesOf(tx),
    contract?.employmentKind,
    await pastAbsencesOf(tx, userId),
    on,
    base.holidayDaysPerYear,
  );
  const rules: StaffLeaveRules = {
    ...base,
    holidayDaysPerYear: base.holidayDaysPerYear - counts.holidayReductionDays,
  };
  return { rules, counts };
}

/** The lesson days of the whole school in the school year of `date`, for a teacher's ferie. */
async function schoolLessonDays(
  tx: TenantTransaction,
  date: string,
): Promise<string[] | undefined> {
  const [year] = await tx
    .select()
    .from(schoolYears)
    .where(and(lte(schoolYears.startsOn, date), gte(schoolYears.endsOn, date)));
  if (!year) return undefined;
  const calendar = await lessonCalendar(tx, year.id);
  return calendar ? lessonDays(calendar) : undefined;
}
