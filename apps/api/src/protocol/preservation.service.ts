import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  DuePreservation,
  Preservation,
  PreservationListQuery,
  RetryPreservation,
  SendPreservation,
} from '@registro/contracts';
import {
  calendarClosures,
  protocolEntries,
  protocolPreservations,
  type TenantTransaction,
} from '@registro/db';
import {
  addDays,
  newId,
  type PreservationPolicy,
  preservationRefusal,
  registerDaysToPreserve,
} from '@registro/domain';
import { and, asc, count, eq, gte, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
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
 * How long a `pending` delivery is taken as still in flight (the conservatore has not answered
 * yet): until then it is not sent again, so that one register never goes twice at once. A
 * technical limit, well beyond the gateway's own timeout, not a choice of the school.
 */
const IN_FLIGHT_MS = 5 * 60_000;

/** Closures entered in the school calendar that close the office too (the patron saint, …). */
const OFFICE_CLOSURE_KINDS = ['local_holiday', 'school_closure'] as const;

/** How far past the range the closures are read, for the deadlines of its last days. */
const DEADLINE_LOOKAHEAD_DAYS = 60;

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
      const sha256 = input.packageId
        ? await deliveredFingerprint(tx, ctx, input.date, register.sha256, input.sha256)
        : register.sha256;
      await tx.insert(protocolPreservations).values({
        id,
        schoolId: ctx.schoolId,
        date: input.date,
        sha256,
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
            sha256,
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
      // Locked: two retries (or a retry and a late answer) never touch the same row at once.
      const row = await rowOf(tx, id, { lock: true });
      if (row.status === 'sent')
        throw unprocessable('already_sent', 'Il registro di questo giorno è già conservato.');
      if (row.status === 'pending' && inFlight(row))
        throw conflict(
          'delivery_in_progress',
          'Il conservatore non ha ancora risposto per questo registro: riprova tra qualche minuto.',
        );
      const policy = await preservationPolicyOf(tx);
      if (!input.packageId) this.checkChannel(policy);
      const register = await dailyRegisterOf(tx, ctx, row.date, { full: true });
      const sha256 = input.packageId
        ? await deliveredFingerprint(tx, ctx, row.date, register.sha256, input.sha256)
        : register.sha256;
      const changed = await tx
        .update(protocolPreservations)
        .set({
          sha256,
          entryCount: register.entries.length,
          channel: input.packageId ? 'manual' : this.gateway.name,
          ...(input.packageId
            ? manualOutcome(input.packageId, row.attempts)
            : // In flight again: a concurrent retry is refused until the conservatore answers.
              { status: 'pending', failureReason: null, lastAttemptAt: new Date() }),
        })
        .where(and(eq(protocolPreservations.id, id), ne(protocolPreservations.status, 'sent')))
        .returning({ id: protocolPreservations.id });
      if (changed.length === 0)
        throw unprocessable('already_sent', 'Il registro di questo giorno è già conservato.');
      return {
        result: { ...register, date: row.date },
        record: {
          action: input.packageId ? 'protocol.preservation_record' : 'protocol.preservation_retry',
          targetId: id,
          details: {
            date: row.date,
            sha256,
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
      const closedDays = await officeClosedDays(
        tx,
        query.from,
        addDays(query.to, DEADLINE_LOOKAHEAD_DAYS),
      );
      return registerDaysToPreserve(
        days,
        new Set(sent.map((s) => s.date)),
        today,
        policy,
        closedDays,
      );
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
      // A sent delivery never changes: an answer that comes after the register was sent another
      // way (by hand, or by a retry that went through first) is only traced, never written.
      const changed = await tx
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
        .where(and(eq(protocolPreservations.id, id), ne(protocolPreservations.status, 'sent')))
        .returning({ id: protocolPreservations.id });
      if (changed.length === 0)
        return {
          result: null,
          record: {
            action: 'protocol.preservation_late_outcome',
            targetId: id,
            details: {
              date,
              sha256: register.sha256,
              accepted: outcome.accepted,
              ...(outcome.accepted ? { packageId: outcome.packageId } : { reason: outcome.reason }),
            },
          },
        };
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

async function rowOf(
  tx: TenantTransaction,
  id: string,
  options: { lock?: boolean } = {},
): Promise<Row> {
  const query = tx.select().from(protocolPreservations).where(eq(protocolPreservations.id, id));
  const [row] = options.lock ? await query.for('update') : await query;
  if (!row) throw notFound('preservation_not_found', 'Invio in conservazione inesistente.');
  return row;
}

/** Whether a pending delivery may still get its answer from the conservatore. */
function inFlight(row: Row): boolean {
  const since = row.lastAttemptAt ?? row.createdAt;
  return Date.now() - since.getTime() < IN_FLIGHT_MS;
}

/**
 * The fingerprint of the file the office delivered by hand: it declares it, and it must be the
 * full register (the one the conservatore gets through the service) or the register as the
 * requester reads it, with the reserved entries masked when they may not read them. What is
 * recorded is the fingerprint of the file actually delivered.
 */
async function deliveredFingerprint(
  tx: TenantTransaction,
  ctx: SchoolContext,
  date: string,
  full: string,
  declared: string | undefined,
): Promise<string> {
  if (!declared)
    throw unprocessable(
      'sha256_required',
      'Indica il file del registro giornaliero che hai caricato sul portale del conservatore.',
    );
  if (declared === full) return declared;
  const asRead = await dailyRegisterOf(tx, ctx, date);
  if (declared === asRead.sha256) return declared;
  throw unprocessable(
    'sha256_mismatch',
    'Il file indicato non è il registro giornaliero di quel giorno: scaricalo di nuovo e riprova.',
  );
}

/** The days the office is closed between `from` and `to`, from the school calendar. */
async function officeClosedDays(
  tx: TenantTransaction,
  from: string,
  to: string,
): Promise<Set<string>> {
  const rows = await tx
    .select({ startsOn: calendarClosures.startsOn, endsOn: calendarClosures.endsOn })
    .from(calendarClosures)
    .where(
      and(
        inArray(calendarClosures.kind, [...OFFICE_CLOSURE_KINDS]),
        isNull(calendarClosures.campusId),
        isNull(calendarClosures.classGroupId),
        isNull(calendarClosures.cancelledAt),
        lte(calendarClosures.startsOn, to),
        gte(calendarClosures.endsOn, from),
      ),
    );
  const days = new Set<string>();
  for (const r of rows)
    for (let d = r.startsOn < from ? from : r.startsOn; d <= r.endsOn && d <= to; d = addDays(d, 1))
      days.add(d);
  return days;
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
