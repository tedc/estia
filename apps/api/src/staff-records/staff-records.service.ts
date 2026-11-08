import { Injectable } from '@nestjs/common';
import type {
  AddStaffDegree,
  CancelRequest,
  CreatedResponse,
  StaffContractRow,
  StaffRecord,
} from '@registro/contracts';
import {
  campuses,
  memberships,
  protocolClasses,
  protocolEntries,
  protocolFileEntries,
  protocolFiles,
  staffContracts,
  staffDegrees,
  type TenantTransaction,
  users,
} from '@registro/db';
import { newId, protocolSignature, protocolYearOf, rolesWith } from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull, max, sql } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { mayReadReserved } from '../protocol/reserved';
import { titolarioClass } from '../protocol/titolario';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

const STAFF_MEMBER_ROLES = rolesWith('staff.member');
/** Titolario: VII «Personale», where the personal files sit. */
const PERSONAL_FILE_CLASS = 'VII';

/**
 * The personal file of a member of the personnel (PERS-8): the legal position with its history
 * (rows of `staff_contracts`, recorded from a date and cancelled, never edited), the degrees, and
 * the fascicolo personale in the protocol. The office of the personnel reads and keeps it; each
 * person reads their own.
 */
@Injectable()
export class StaffRecordsService {
  constructor(private readonly actions: SchoolActions) {}

  get(ctx: SchoolContext, userId: string): Promise<StaffRecord> {
    if (userId !== ctx.userId && !hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Il fascicolo lo vedono la segreteria e la persona.');
    return this.actions.read(ctx, async (tx) => {
      const person = await staffMember(tx, userId);
      const rows = await tx
        .select({ c: staffContracts, campusName: campuses.name })
        .from(staffContracts)
        .leftJoin(campuses, eq(campuses.id, staffContracts.campusId))
        .where(eq(staffContracts.userId, userId))
        .orderBy(desc(staffContracts.validFrom), desc(staffContracts.createdAt));
      const contracts: StaffContractRow[] = rows.map(({ c, campusName }) => ({
        id: c.id,
        validFrom: c.validFrom,
        serviceStartOn: c.serviceStartOn,
        weeklyMinutes: c.weeklyMinutes,
        partTimePercent: c.partTimePercent,
        qualification: c.qualification,
        employmentKind: c.employmentKind,
        competitionClass: c.competitionClass,
        campusId: c.campusId,
        campusName,
        serviceEndOn: c.serviceEndOn,
        endReason: c.endReason,
        recordedAt: c.createdAt.toISOString(),
        cancelled: c.cancelledAt !== null,
        cancellationReason: c.cancellationReason,
      }));
      const today = todayInItaly();
      const current = contracts.find((c) => !c.cancelled && c.validFrom <= today) ?? null;
      const degrees = await tx
        .select()
        .from(staffDegrees)
        .where(and(eq(staffDegrees.userId, userId), isNull(staffDegrees.cancelledAt)))
        .orderBy(desc(staffDegrees.year), asc(staffDegrees.title));

      const [file] = await tx
        .select({ f: protocolFiles, code: protocolClasses.code })
        .from(protocolFiles)
        .innerJoin(protocolClasses, eq(protocolClasses.id, protocolFiles.classId))
        .where(eq(protocolFiles.staffUserId, userId));
      const entries = file
        ? await tx
            .select({ e: protocolEntries })
            .from(protocolFileEntries)
            .innerJoin(protocolEntries, eq(protocolEntries.id, protocolFileEntries.entryId))
            .where(
              and(
                eq(protocolFileEntries.fileId, file.f.id),
                isNull(protocolFileEntries.cancelledAt),
              ),
            )
            .orderBy(desc(protocolEntries.year), desc(protocolEntries.number))
        : [];
      return {
        userId,
        displayName: person.displayName,
        roles: person.roles,
        current,
        contracts,
        degrees: degrees.map((d) => ({
          id: d.id,
          title: d.title,
          institution: d.institution,
          year: d.year,
        })),
        file: file
          ? {
              id: file.f.id,
              signature: `${file.code}/${file.f.year}/${file.f.number}`,
              closed: file.f.closedAt !== null,
              entries: entries.map(({ e }) => ({
                entryId: e.id,
                signature: protocolSignature(e.number, e.year),
                registeredAt: e.registeredAt.toISOString(),
                direction: e.direction,
                subject: mayReadReserved(ctx, e)
                  ? e.cancelledAt
                    ? `${e.subject} (annullata)`
                    : e.subject
                  : 'Riservato',
              })),
            }
          : null,
      };
    });
  }

  /** Opens the fascicolo personale in the protocol: once per person. */
  openFile(ctx: SchoolContext, userId: string): Promise<CreatedResponse> {
    requireOffice(ctx);
    if (!hasCapability(ctx, 'protocol.register'))
      throw forbidden('protocol_register_required', 'Il fascicolo lo apre chi protocolla.');
    const id = newId('protocolFile');
    return this.actions.write(ctx, async (tx) => {
      const person = await staffMember(tx, userId);
      const [existing] = await tx
        .select({ id: protocolFiles.id })
        .from(protocolFiles)
        .where(eq(protocolFiles.staffUserId, userId));
      if (existing) throw conflict('file_exists', 'Il fascicolo personale è già aperto.');
      const classId = await titolarioClass(tx, ctx, PERSONAL_FILE_CLASS, 'Personale');
      const year = protocolYearOf(todayInItaly());
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`protocol_files:${classId}:${year}`}))`,
      );
      const [last] = await tx
        .select({ number: max(protocolFiles.number) })
        .from(protocolFiles)
        .where(and(eq(protocolFiles.classId, classId), eq(protocolFiles.year, year)));
      await tx.insert(protocolFiles).values({
        id,
        schoolId: ctx.schoolId,
        classId,
        year,
        number: (last?.number ?? 0) + 1,
        subject: `Fascicolo personale di ${person.displayName}`,
        openedBy: ctx.userId,
        staffUserId: userId,
      });
      return {
        result: { id },
        record: { action: 'protocol_file.open', targetId: id, details: { staffUserId: userId } },
      };
    });
  }

  addDegree(ctx: SchoolContext, userId: string, input: AddStaffDegree): Promise<CreatedResponse> {
    requireOffice(ctx);
    const id = newId('staffDegree');
    return this.actions.write(ctx, async (tx) => {
      await staffMember(tx, userId);
      await tx.insert(staffDegrees).values({
        id,
        schoolId: ctx.schoolId,
        userId,
        title: input.title,
        institution: input.institution || null,
        year: input.year ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'staff_degree.add', targetId: id, details: { userId } },
      };
    });
  }

  cancelDegree(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffDegrees).where(eq(staffDegrees.id, id));
      if (!row) throw notFound('degree_not_found', 'Titolo inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Il titolo è già annullato.');
      await tx
        .update(staffDegrees)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffDegrees.id, id));
      return {
        result: { id },
        record: { action: 'staff_degree.cancel', targetId: id, details: input },
      };
    });
  }

  /** A wrong row of the legal position is cancelled with a reason; the history stays. */
  cancelContract(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffContracts).where(eq(staffContracts.id, id));
      if (!row) throw notFound('contract_not_found', 'Riga inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'La riga è già annullata.');
      await tx
        .update(staffContracts)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffContracts.id, id));
      return {
        result: { id },
        record: { action: 'staff_contract.cancel', targetId: id, details: input },
      };
    });
  }
}

function requireOffice(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'staff.admin'))
    throw forbidden('role_required', 'Il fascicolo lo tiene la segreteria del personale.');
}

/** A member of the personnel of this school (RLS hides other schools), with their roles. */
export async function staffMember(tx: TenantTransaction, userId: string) {
  const rows = await tx
    .select({ role: memberships.role, displayName: users.displayName })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.userId, userId), inArray(memberships.role, [...STAFF_MEMBER_ROLES])));
  const first = rows[0];
  if (!first) throw notFound('member_not_found', 'Persona non del personale della scuola.');
  return { displayName: first.displayName, roles: [...new Set(rows.map((r) => r.role))] };
}
