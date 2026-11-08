import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  DuePreservation,
  Preservation,
  PreservationListQuery,
  RetryPreservation,
  SendPreservation,
} from '@registro/contracts';
import { protocolEntries, protocolPreservations, type TenantTransaction } from '@registro/db';
import {
  addDays,
  newId,
  type PreservationPolicy,
  preservationRefusal,
  registerDaysToPreserve,
} from '@registro/domain';
import { and, asc, count, eq, gte, lte, sql } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { ApiError, conflict, notFound, unprocessable } from '../common/api-errors';
import { PRESERVATION_GATEWAY } from '../common/tokens';
import type { SchoolContext } from '../school-context/school-context';
import { preservationPolicyOf } from '../school-settings/criteria';
import type { PreservationGateway } from './preservation-gateway';
import { dailyRegisterOf, requireReader } from './protocol.service';

type Row = typeof protocolPreservations.$inferSelect;

/** At most a year of days at once. */
const MAX_DAYS = 366;

/**
 * The daily register of protocol sent to preservation (PROT-1, DPCM 3 dicembre 2013, art. 7):
 * once per day, after the day is over, through the conservatore or recorded by the office when it
 * delivered it by hand (as the school chose, `preservation-settings`). A refused delivery stays
 * `failed` and is sent again; a sent one never changes. Every step is in audit_log.
 */
@Injectable()
export class PreservationService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(PRESERVATION_GATEWAY) private readonly gateway: PreservationGateway,
  ) {}

  async send(ctx: SchoolContext, input: SendPreservation): Promise<Preservation> {
    requireReader(ctx);
    this.checkSimulation(input);
    const id = newId('protocolPreservation');
    const today = todayInItaly();
    const prepared = await this.actions.write(ctx, async (tx) => {
      const policy = await preservationPolicyOf(tx);
      if (!input.packageId) this.checkChannel(policy);
      const [existing] = await tx
        .select({ id: protocolPreservations.id })
        .from(protocolPreservations)
        .where(eq(protocolPreservations.date, input.date));
      if (existing)
        throw conflict('already_exists', 'Il registro di questo giorno è già stato inviato.');
      const register = await dailyRegisterOf(tx, ctx, input.date, { full: true });
      const refusal = preservationRefusal(input.date, today, register.entries.length, policy);
      if (refusal) throw refusalError(refusal);
      const manual = input.packageId ? manualOutcome(input.packageId) : {};
      await tx.insert(protocolPreservations).values({
        id,
        schoolId: ctx.schoolId,
        date: input.date,
        sha256: register.sha256,
        entryCount: register.entries.length,
        channel: input.packageId ? 'manual' : this.gateway.name,
        requestedBy: ctx.userId,
        ...manual,
      });
      return {
        result: register,
        record: {
          action: input.packageId ? 'protocol.preservation_record' : 'protocol.preservation_send',
          targetId: id,
          details: {
            date: input.date,
            sha256: register.sha256,
            count: register.entries.length,
            ...(input.packageId ? { packageId: input.packageId } : {}),
          },
        },
      };
    });
    if (!input.packageId) await this.deliver(ctx, id, input.date, prepared, input.simulateRefusal);
    return this.get(ctx, id);
  }

  /** Sends again a failed (or stuck) delivery, with the register as it reads now. */
  async retry(ctx: SchoolContext, id: string, input: RetryPreservation): Promise<Preservation> {
    requireReader(ctx);
    this.checkSimulation(input);
    const prepared = await this.actions.write(ctx, async (tx) => {
      const row = await rowOf(tx, id);
      if (row.status === 'sent')
        throw unprocessable('already_sent', 'Il registro di questo giorno è già conservato.');
      const policy = await preservationPolicyOf(tx);
      if (!input.packageId) this.checkChannel(policy);
      const register = await dailyRegisterOf(tx, ctx, row.date, { full: true });
      await tx
        .update(protocolPreservations)
        .set({
          sha256: register.sha256,
          entryCount: register.entries.length,
          channel: input.packageId ? 'manual' : this.gateway.name,
          ...(input.packageId ? manualOutcome(input.packageId, row.attempts) : {}),
        })
        .where(eq(protocolPreservations.id, id));
      return {
        result: { ...register, date: row.date },
        record: {
          action: input.packageId ? 'protocol.preservation_record' : 'protocol.preservation_retry',
          targetId: id,
          details: {
            date: row.date,
            sha256: register.sha256,
            ...(input.packageId ? { packageId: input.packageId } : {}),
          },
        },
      };
    });
    if (!input.packageId)
      await this.deliver(ctx, id, prepared.date, prepared, input.simulateRefusal);
    return this.get(ctx, id);
  }

  list(ctx: SchoolContext, query: PreservationListQuery): Promise<Preservation[]> {
    requireReader(ctx);
    checkRange(query.from, query.to);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(protocolPreservations)
        .where(
          and(
            gte(protocolPreservations.date, query.from),
            lte(protocolPreservations.date, query.to),
          ),
        )
        .orderBy(asc(protocolPreservations.date));
      return rows.map(toPreservation);
    });
  }

  /** The past days of the range whose register still has to be sent, as the school chose. */
  due(ctx: SchoolContext, query: PreservationListQuery): Promise<DuePreservation[]> {
    requireReader(ctx);
    checkRange(query.from, query.to);
    const today = todayInItaly();
    return this.actions.read(ctx, async (tx) => {
      const policy = await preservationPolicyOf(tx);
      const local = sql<string>`((${protocolEntries.registeredAt} at time zone 'Europe/Rome')::date)::text`;
      const counts = await tx
        .select({ date: local, n: count() })
        .from(protocolEntries)
        .where(
          sql`(${protocolEntries.registeredAt} at time zone 'Europe/Rome')::date between ${query.from}::date and ${query.to}::date`,
        )
        .groupBy(local);
      const byDate = new Map(counts.map((c) => [c.date, Number(c.n)]));
      const sent = await tx
        .select({ date: protocolPreservations.date })
        .from(protocolPreservations)
        .where(
          and(
            eq(protocolPreservations.status, 'sent'),
            gte(protocolPreservations.date, query.from),
            lte(protocolPreservations.date, query.to),
          ),
        );
      const days = [];
      for (let d = query.from; d <= query.to; d = addDays(d, 1))
        days.push({ date: d, entryCount: byDate.get(d) ?? 0 });
      return registerDaysToPreserve(days, new Set(sent.map((s) => s.date)), today, policy);
    });
  }

  private async get(ctx: SchoolContext, id: string): Promise<Preservation> {
    return this.actions.read(ctx, async (tx) => toPreservation(await rowOf(tx, id)));
  }

  /** Hands the package to the conservatore, outside any transaction, then records the outcome. */
  private async deliver(
    ctx: SchoolContext,
    id: string,
    date: string,
    register: { csv: string; sha256: string },
    simulateRefusal?: boolean,
  ): Promise<void> {
    const outcome = await this.gateway
      .send(
        {
          reference: id,
          schoolId: ctx.schoolId,
          date,
          filename: `registro-protocollo-${date}.csv`,
          content: Buffer.from(register.csv, 'utf8'),
          sha256: register.sha256,
        },
        { simulateRefusal },
      )
      .catch((): { accepted: false; reason: string } => ({
        accepted: false,
        reason: 'Il conservatore non ha risposto: riprova più tardi.',
      }));
    const now = new Date();
    await this.actions.write(ctx, async (tx) => {
      await tx
        .update(protocolPreservations)
        .set(
          outcome.accepted
            ? {
                status: 'sent',
                packageId: outcome.packageId,
                failureReason: null,
                sentAt: now,
                lastAttemptAt: now,
                attempts: sql`${protocolPreservations.attempts} + 1`,
              }
            : {
                status: 'failed',
                failureReason: outcome.reason,
                lastAttemptAt: now,
                attempts: sql`${protocolPreservations.attempts} + 1`,
              },
        )
        .where(eq(protocolPreservations.id, id));
      return {
        result: null,
        record: {
          action: outcome.accepted ? 'protocol.preservation_sent' : 'protocol.preservation_failed',
          targetId: id,
          details: outcome.accepted
            ? { date, sha256: register.sha256, packageId: outcome.packageId }
            : { date, sha256: register.sha256, reason: outcome.reason },
        },
      };
    });
  }

  private checkSimulation(input: { simulateRefusal?: boolean; packageId?: string }) {
    if (input.simulateRefusal && (!this.gateway.simulates || input.packageId))
      throw unprocessable(
        'simulation_unavailable',
        'Il rifiuto si simula solo con il conservatore finto di sviluppo.',
      );
  }

  /** Without a package id the conservatore sends it: the school must send that way, and have one. */
  private checkChannel(policy: PreservationPolicy) {
    if (policy.mode === 'manual')
      throw unprocessable(
        'package_id_required',
        'La scuola versa il registro a mano: indica l’identificativo del pacchetto ricevuto dal conservatore.',
      );
    if (!this.gateway.available)
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'preservation_unavailable',
        'Nessun conservatore è collegato al registro: versa il registro a mano e indica il pacchetto.',
      );
  }
}

/** A delivery the office made by hand: sent now, with the package id it was given. */
function manualOutcome(packageId: string, attempts = 0) {
  const now = new Date();
  return {
    status: 'sent',
    packageId,
    failureReason: null,
    sentAt: now,
    lastAttemptAt: now,
    attempts: attempts + 1,
  };
}

async function rowOf(tx: TenantTransaction, id: string): Promise<Row> {
  const [row] = await tx
    .select()
    .from(protocolPreservations)
    .where(eq(protocolPreservations.id, id));
  if (!row) throw notFound('preservation_not_found', 'Invio in conservazione inesistente.');
  return row;
}

function checkRange(from: string, to: string) {
  if (addDays(from, MAX_DAYS) <= to)
    throw unprocessable('range_too_long', 'Si guarda al massimo un anno alla volta.');
}

function refusalError(refusal: 'register_day_not_over' | 'register_day_empty') {
  return refusal === 'register_day_not_over'
    ? unprocessable(
        'register_day_not_over',
        'Il registro di oggi è ancora aperto: si invia dal giorno dopo.',
      )
    : unprocessable(
        'register_day_empty',
        'Quel giorno non ha registrazioni e la scuola non invia i giorni vuoti.',
      );
}

function toPreservation(r: Row): Preservation {
  return {
    id: r.id,
    date: r.date,
    status: r.status as Preservation['status'],
    sha256: r.sha256,
    entryCount: r.entryCount,
    channel: r.channel,
    packageId: r.packageId,
    failureReason: r.failureReason,
    attempts: r.attempts,
    lastAttemptAt: r.lastAttemptAt?.toISOString() ?? null,
    sentAt: r.sentAt?.toISOString() ?? null,
    requestedBy: r.requestedBy,
  };
}
