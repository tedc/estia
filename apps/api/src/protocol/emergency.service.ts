import { Injectable } from '@nestjs/common';
import type {
  ClosedEmergencyRegister,
  CloseEmergencyRegister,
  CreatedResponse,
  EmergencyRegister,
  OpenEmergencyRegister,
  RegisterEmergencyEntry,
  RegisteredEmergencyEntry,
} from '@registro/contracts';
import {
  protocolClasses,
  protocolEmergencyEntries,
  protocolEmergencyRegisters,
  protocolEntries,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  type EmergencyNumbering,
  type EmergencyRegisterRules,
  type EmergencyTimeProblem,
  emergencySignature,
  emergencyTimeProblem,
  newId,
  protocolSignature,
  protocolYearOf,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull, max, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { hasCapability, requireAnyRole, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { emergencyRulesOf } from '../school-settings/criteria';
import { requireReader } from './protocol.service';
import { registerProtocolEntry } from './register';

type RegisterRow = typeof protocolEmergencyRegisters.$inferSelect;

const TIME_PROBLEMS: Record<Exclude<EmergencyTimeProblem, null>, string> = {
  in_future: 'La data e l’ora non possono essere nel futuro.',
  before_start: 'La data e l’ora sono prima dell’inizio dell’interruzione.',
  after_end: 'La data e l’ora sono dopo la fine dell’interruzione.',
};

/**
 * The emergency register (DPR 445/2000, art. 63). When the protocol system cannot be used, the
 * responsible of the service authorises it with the cause and the start of the interruption;
 * the office registers documents in it with their own numbering; at the end of the interruption
 * it is closed and every entry gets, in order, a number of the ordinary register, which keeps the
 * link to the emergency number. The prefix, the numbering and who authorises are the school's.
 */
@Injectable()
export class ProtocolEmergencyService {
  constructor(private readonly actions: SchoolActions) {}

  open(ctx: SchoolContext, input: OpenEmergencyRegister): Promise<CreatedResponse> {
    const id = newId('emergencyRegister');
    return this.actions.write(ctx, async (tx) => {
      const rules = await emergencyRulesOf(tx);
      requireAnyRole(ctx, rules.openers);
      const startedAt = new Date(input.startedAt);
      if (startedAt.getTime() > Date.now())
        throw unprocessable('emergency_time_invalid', TIME_PROBLEMS.in_future);
      await lockEmergency(tx, ctx.schoolId);
      const [open] = await tx
        .select({ id: protocolEmergencyRegisters.id })
        .from(protocolEmergencyRegisters)
        .where(isNull(protocolEmergencyRegisters.closedAt));
      if (open)
        throw unprocessable(
          'emergency_register_open',
          'C’è già un registro di emergenza aperto: chiudilo prima di aprirne un altro.',
        );
      const year = protocolYearOf(todayInItaly(startedAt));
      const [last] = await tx
        .select({ number: max(protocolEmergencyRegisters.number) })
        .from(protocolEmergencyRegisters)
        .where(eq(protocolEmergencyRegisters.year, year));
      const number = (last?.number ?? 0) + 1;
      await tx.insert(protocolEmergencyRegisters).values({
        id,
        schoolId: ctx.schoolId,
        year,
        number,
        prefix: rules.prefix,
        numbering: rules.numbering,
        reason: input.reason,
        startedAt,
        openedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'protocol.emergency_open',
          targetId: id,
          details: { year, number, ...input, prefix: rules.prefix, numbering: rules.numbering },
        },
      };
    });
  }

  addEntry(
    ctx: SchoolContext,
    registerId: string,
    input: RegisterEmergencyEntry,
  ): Promise<RegisteredEmergencyEntry> {
    if (!hasCapability(ctx, 'protocol.register'))
      throw forbidden('protocol_register_required', 'Protocolla la segreteria o la presidenza.');
    const id = newId('emergencyEntry');
    return this.actions.write(ctx, async (tx) => {
      await lockEmergency(tx, ctx.schoolId);
      const register = await registerOf(tx, registerId);
      if (register.closedAt)
        throw unprocessable(
          'emergency_register_closed',
          'Il registro di emergenza è chiuso: registra il documento nel protocollo ordinario.',
        );
      const registeredAt = new Date(input.registeredAt);
      const problem = emergencyTimeProblem(registeredAt, register, new Date());
      if (problem) throw unprocessable('emergency_time_invalid', TIME_PROBLEMS[problem]);
      const [klass] = await tx
        .select({ id: protocolClasses.id })
        .from(protocolClasses)
        .where(and(eq(protocolClasses.id, input.classId), isNull(protocolClasses.cancelledAt)));
      if (!klass)
        throw unprocessable(
          'unknown_protocol_class',
          'La classe del titolario non esiste o è ritirata.',
        );
      // `register`: the sequence of this register, with its year; `year`: one sequence for all
      // the emergency registers of the calendar year of the entry.
      const byRegister = register.numbering === 'register';
      const year = byRegister ? register.year : protocolYearOf(todayInItaly(registeredAt));
      const [last] = await tx
        .select({ number: max(protocolEmergencyEntries.number) })
        .from(protocolEmergencyEntries)
        .where(
          byRegister
            ? eq(protocolEmergencyEntries.registerId, register.id)
            : eq(protocolEmergencyEntries.year, year),
        );
      const number = (last?.number ?? 0) + 1;
      await tx.insert(protocolEmergencyEntries).values({
        id,
        schoolId: ctx.schoolId,
        registerId: register.id,
        year,
        number,
        registeredAt,
        registeredBy: ctx.userId,
        direction: input.direction,
        correspondent: input.correspondent,
        subject: input.subject,
        classId: input.classId,
        senderReference: input.senderReference ?? null,
        senderDate: input.senderDate ?? null,
        documentSha256: input.documentSha256 ?? null,
      });
      const signature = signatureOf(register, number, year);
      return {
        result: { id, number, year, signature, registeredAt: registeredAt.toISOString() },
        record: {
          action: 'protocol.emergency_register',
          targetId: id,
          details: {
            registerId: register.id,
            number,
            year,
            signature,
            direction: input.direction,
            documentSha256: input.documentSha256 ?? null,
          },
        },
      };
    });
  }

  /**
   * The end of the interruption: the register closes, and each of its entries, in the order of
   * the emergency numbers, gets the next number of the ordinary register (art. 63, c. 5).
   */
  close(
    ctx: SchoolContext,
    registerId: string,
    input: CloseEmergencyRegister,
  ): Promise<ClosedEmergencyRegister> {
    return this.actions.write(ctx, async (tx) => {
      const rules: EmergencyRegisterRules = await emergencyRulesOf(tx);
      requireAnyRole(ctx, rules.openers);
      await lockEmergency(tx, ctx.schoolId);
      const register = await registerOf(tx, registerId);
      if (register.closedAt)
        throw unprocessable('emergency_register_closed', 'Il registro di emergenza è già chiuso.');
      const endedAt = input.endedAt ? new Date(input.endedAt) : new Date();
      const problem = emergencyTimeProblem(
        endedAt,
        { startedAt: register.startedAt, endedAt: null },
        new Date(),
      );
      if (problem) throw unprocessable('emergency_time_invalid', TIME_PROBLEMS[problem]);
      const entries = await tx
        .select()
        .from(protocolEmergencyEntries)
        .where(eq(protocolEmergencyEntries.registerId, register.id))
        .orderBy(asc(protocolEmergencyEntries.year), asc(protocolEmergencyEntries.number));
      if (entries.some((e) => e.registeredAt.getTime() > endedAt.getTime()))
        throw unprocessable(
          'emergency_time_invalid',
          'La fine dell’interruzione è prima di un documento registrato in emergenza.',
        );
      await tx
        .update(protocolEmergencyRegisters)
        .set({ endedAt, closedAt: new Date(), closedBy: ctx.userId })
        .where(eq(protocolEmergencyRegisters.id, register.id));

      const carried: ClosedEmergencyRegister['carried'] = [];
      for (const e of entries) {
        const entry = await registerProtocolEntry(
          tx,
          ctx,
          {
            direction: e.direction,
            correspondent: e.correspondent,
            subject: e.subject,
            classId: e.classId,
            ...(e.senderReference ? { senderReference: e.senderReference } : {}),
            ...(e.senderDate ? { senderDate: e.senderDate } : {}),
            ...(e.documentSha256 ? { documentSha256: e.documentSha256 } : {}),
            reserved: false,
            reservedFor: [],
          },
          { emergencyEntryId: e.id },
        );
        carried.push({
          emergencyEntryId: e.id,
          emergencyNumber: e.number,
          emergencySignature: signatureOf(register, e.number, e.year),
          entryId: entry.id,
          number: entry.number,
          year: entry.year,
          signature: entry.signature,
        });
      }
      return {
        result: { id: register.id, carried },
        record: {
          action: 'protocol.emergency_close',
          targetId: register.id,
          details: {
            endedAt: endedAt.toISOString(),
            carried: carried.map((c) => ({
              emergencySignature: c.emergencySignature,
              entryId: c.entryId,
              signature: c.signature,
            })),
          },
        },
      };
    });
  }

  list(ctx: SchoolContext): Promise<EmergencyRegister[]> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ id: protocolEmergencyRegisters.id })
        .from(protocolEmergencyRegisters)
        .orderBy(desc(protocolEmergencyRegisters.startedAt));
      return registersWithEntries(
        tx,
        rows.map((r) => r.id),
      );
    });
  }

  get(ctx: SchoolContext, id: string): Promise<EmergencyRegister> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      await registerOf(tx, id);
      const [found] = await registersWithEntries(tx, [id]);
      return found as EmergencyRegister;
    });
  }
}

const opener = alias(users, 'opener');
const closer = alias(users, 'closer');
const registrar = alias(users, 'registrar');

async function registersWithEntries(
  tx: TenantTransaction,
  ids: string[],
): Promise<EmergencyRegister[]> {
  if (ids.length === 0) return [];
  const registers = await tx
    .select({
      r: protocolEmergencyRegisters,
      openedBy: opener.displayName,
      closedBy: closer.displayName,
    })
    .from(protocolEmergencyRegisters)
    .innerJoin(opener, eq(opener.id, protocolEmergencyRegisters.openedBy))
    .leftJoin(closer, eq(closer.id, protocolEmergencyRegisters.closedBy))
    .where(inArray(protocolEmergencyRegisters.id, ids))
    .orderBy(desc(protocolEmergencyRegisters.startedAt));
  const entries = await tx
    .select({
      e: protocolEmergencyEntries,
      code: protocolClasses.code,
      by: registrar.displayName,
      carriedId: protocolEntries.id,
      carriedNumber: protocolEntries.number,
      carriedYear: protocolEntries.year,
    })
    .from(protocolEmergencyEntries)
    .innerJoin(protocolClasses, eq(protocolClasses.id, protocolEmergencyEntries.classId))
    .innerJoin(registrar, eq(registrar.id, protocolEmergencyEntries.registeredBy))
    .leftJoin(protocolEntries, eq(protocolEntries.emergencyEntryId, protocolEmergencyEntries.id))
    .where(inArray(protocolEmergencyEntries.registerId, ids))
    .orderBy(asc(protocolEmergencyEntries.year), asc(protocolEmergencyEntries.number));
  return registers.map(({ r, openedBy, closedBy }) => ({
    id: r.id,
    number: r.number,
    year: r.year,
    numbering: r.numbering as EmergencyNumbering,
    prefix: r.prefix,
    reason: r.reason,
    startedAt: r.startedAt.toISOString(),
    endedAt: r.endedAt?.toISOString() ?? null,
    openedByName: openedBy,
    closedByName: closedBy ?? null,
    entries: entries
      .filter(({ e }) => e.registerId === r.id)
      .map(({ e, code, by, carriedId, carriedNumber, carriedYear }) => ({
        id: e.id,
        number: e.number,
        year: e.year,
        signature: signatureOf(r, e.number, e.year),
        registeredAt: e.registeredAt.toISOString(),
        direction: e.direction,
        correspondent: e.correspondent,
        subject: e.subject,
        classificationCode: code,
        registeredByName: by,
        carriedEntryId: carriedId ?? null,
        carriedSignature:
          carriedNumber != null && carriedYear != null
            ? protocolSignature(carriedNumber, carriedYear)
            : null,
      })),
  }));
}

function signatureOf(register: RegisterRow, number: number, year: number): string {
  return emergencySignature({
    prefix: register.prefix,
    numbering: register.numbering as EmergencyNumbering,
    registerNumber: register.number,
    number,
    year,
  });
}

async function registerOf(tx: TenantTransaction, id: string): Promise<RegisterRow> {
  const [row] = await tx
    .select()
    .from(protocolEmergencyRegisters)
    .where(eq(protocolEmergencyRegisters.id, id));
  if (!row) throw notFound('emergency_register_not_found', 'Registro di emergenza inesistente.');
  return row;
}

/** One lock per school for the emergency registers and their numbers. */
function lockEmergency(tx: TenantTransaction, schoolId: string) {
  return tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`protocol-emergency:${schoolId}`}))`,
  );
}
