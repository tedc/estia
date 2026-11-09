import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  AddTitolarioClass,
  CancelProtocolEntry,
  CancelRequest,
  CreatedResponse,
  DailyRegister,
  LoadedTitolario,
  ProtocolEntry,
  ProtocolListQuery,
  RegisteredProtocolEntry,
  RegisterProtocolEntry,
  TitolarioClass,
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
  DEFAULT_TITOLARIO,
  dailyRegisterCsv,
  type EmergencyNumbering,
  emergencySignature,
  newId,
  parentTitolarioCode,
  protocolSignature,
} from '@registro/domain';
import { and, asc, eq, isNull, type SQL, sql } from 'drizzle-orm';
import { hasCapability } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { registerProtocolEntry } from './register';
import { mayReadReserved } from './reserved';
import { entryCodes, segnaturaOf } from './segnatura';

/**
 * The protocol register (protocollo informatico) and the titolario that classifies it. The office
 * registers documents in, out and internal; who answers for the protocol service (the principal,
 * the DSGA) keeps the titolario and annuls entries, citing the authorisation.
 */
@Injectable()
export class ProtocolService {
  constructor(private readonly actions: SchoolActions) {}

  // ── Titolario ──────────────────────────────────────────────────────────────

  classes(ctx: SchoolContext): Promise<TitolarioClass[]> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx.select().from(protocolClasses).orderBy(asc(protocolClasses.createdAt));
      return rows.map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        parentId: r.parentId,
        cancellation: cancellationOf(r),
      }));
    });
  }

  addClass(ctx: SchoolContext, input: AddTitolarioClass): Promise<CreatedResponse> {
    requireResponsible(ctx);
    const id = newId('protocolClass');
    return this.actions.write(ctx, async (tx) => {
      const active = await activeClasses(tx);
      if (active.has(input.code))
        throw unprocessable(
          'class_code_taken',
          'Il titolario ha già una classe con questo codice.',
        );
      const parent = parentTitolarioCode(input.code);
      const parentId = parent ? active.get(parent) : null;
      if (parentId === undefined)
        throw unprocessable('parent_class_missing', `Manca la voce ${parent} del titolario.`);
      await tx.insert(protocolClasses).values({
        id,
        schoolId: ctx.schoolId,
        code: input.code,
        title: input.title,
        parentId,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'protocol.class_add', targetId: id, details: input },
      };
    });
  }

  /** The default titolario: adds the classes whose code the school does not have yet. */
  loadDefaults(ctx: SchoolContext): Promise<LoadedTitolario> {
    requireResponsible(ctx);
    return this.actions.write(ctx, async (tx) => {
      const active = await activeClasses(tx);
      let added = 0;
      // Parents come before their classes in the list, so each parent is known when needed.
      for (const c of DEFAULT_TITOLARIO) {
        if (active.has(c.code)) continue;
        const parent = parentTitolarioCode(c.code);
        const parentId = parent ? active.get(parent) : null;
        if (parentId === undefined) continue;
        const id = newId('protocolClass');
        await tx.insert(protocolClasses).values({
          id,
          schoolId: ctx.schoolId,
          code: c.code,
          title: c.title,
          parentId,
          createdBy: ctx.userId,
        });
        active.set(c.code, id);
        added += 1;
      }
      return {
        result: { added },
        record: { action: 'protocol.titolario_load', targetId: ctx.schoolId, details: { added } },
      };
    });
  }

  /** A class no longer used for new entries; the entries that cite it keep it. */
  retireClass(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireResponsible(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(protocolClasses).where(eq(protocolClasses.id, id));
      if (!row) throw notFound('protocol_class_not_found', 'Classe del titolario inesistente.');
      if (row.cancelledAt) throw unprocessable('already_retired', 'La classe è già ritirata.');
      await tx
        .update(protocolClasses)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(protocolClasses.id, id));
      return {
        result: { id },
        record: { action: 'protocol.class_retire', targetId: id, details: input },
      };
    });
  }

  // ── Register ───────────────────────────────────────────────────────────────

  register(ctx: SchoolContext, input: RegisterProtocolEntry): Promise<RegisteredProtocolEntry> {
    if (!hasCapability(ctx, 'protocol.register'))
      throw forbidden('protocol_register_required', 'Protocolla la segreteria o la presidenza.');
    return this.actions.write(ctx, async (tx) => {
      const entry = await registerProtocolEntry(tx, ctx, input);
      return {
        result: entry,
        record: {
          action: 'protocol.register',
          targetId: entry.id,
          details: {
            number: entry.number,
            year: entry.year,
            direction: input.direction,
            documentSha256: entry.documentSha256,
            segnatura: entry.segnatura,
          },
        },
      };
    });
  }

  list(ctx: SchoolContext, query: ProtocolListQuery): Promise<ProtocolEntry[]> {
    requireReader(ctx);
    return this.actions.read(ctx, (tx) =>
      entriesWhere(
        tx,
        ctx,
        and(
          eq(protocolEntries.year, query.year),
          query.direction ? eq(protocolEntries.direction, query.direction) : undefined,
        ),
      ),
    );
  }

  entry(ctx: SchoolContext, id: string): Promise<ProtocolEntry> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      const [row] = await tx.select().from(protocolEntries).where(eq(protocolEntries.id, id));
      if (!row) throw notFound('protocol_entry_not_found', 'Registrazione inesistente.');
      if (!mayReadReserved(ctx, row))
        throw forbidden('reserved_entry', 'La registrazione è riservata.');
      const [found] = await entriesWhere(tx, ctx, eq(protocolEntries.id, id), {
        segnaturaXml: true,
      });
      return found as ProtocolEntry;
    });
  }

  /**
   * The Segnatura.xml of an entry, to send with the document to another AOO (Linee guida AgID,
   * allegato 6). 422 `segnatura_codes_missing` while the school has not written its codes.
   */
  async segnaturaXml(
    ctx: SchoolContext,
    id: string,
  ): Promise<{ number: number; year: number; xml: string }> {
    const entry = await this.entry(ctx, id);
    if (!entry.segnaturaXml)
      throw unprocessable(
        'segnatura_codes_missing',
        'La registrazione non ha la segnatura: è di prima che la scuola scrivesse codice IPA, AOO e registro (li scrivono il dirigente o il DSGA).',
      );
    return { number: entry.number, year: entry.year, xml: entry.segnaturaXml };
  }

  /** The annulment (DPR 445/2000, art. 54): reason and authorisation; the number stays taken. */
  cancel(ctx: SchoolContext, id: string, input: CancelProtocolEntry): Promise<CreatedResponse> {
    requireResponsible(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(protocolEntries).where(eq(protocolEntries.id, id));
      if (!row) throw notFound('protocol_entry_not_found', 'Registrazione inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'La registrazione è già stata annullata.');
      await tx
        .update(protocolEntries)
        .set({
          ...cancellationBy(ctx, input.reason),
          cancellationAuthorization: input.authorization,
        })
        .where(eq(protocolEntries.id, id));
      return {
        result: { id },
        record: {
          action: 'protocol.cancel',
          targetId: id,
          details: { number: row.number, year: row.year, ...input },
        },
      };
    });
  }

  /**
   * The daily register (DPCM 3 dicembre 2013, art. 7): the entries registered on a day, annulled
   * ones included, as CSV; its SHA-256 lets anyone check the exported file. Reading it is audited.
   */
  dailyRegister(ctx: SchoolContext, date: string): Promise<DailyRegister & { csv: string }> {
    requireReader(ctx);
    return this.actions.write(ctx, async (tx) => {
      const { entries, csv, sha256 } = await dailyRegisterOf(tx, ctx, date);
      return {
        result: { date, entries, sha256, csv },
        record: {
          action: 'protocol.daily_register',
          targetId: ctx.schoolId,
          details: { date, count: entries.length, sha256 },
        },
      };
    });
  }
}

const RESERVED = 'Riservato';

/**
 * The daily register of `date` inside the caller's transaction: its entries, the CSV and the
 * CSV's SHA-256. `full` reads reserved entries whole, whoever asks: the copy for the conservatore.
 */
export async function dailyRegisterOf(
  tx: TenantTransaction,
  ctx: SchoolContext,
  date: string,
  options: { full?: boolean } = {},
): Promise<{ entries: ProtocolEntry[]; csv: string; sha256: string }> {
  const entries = await entriesWhere(
    tx,
    ctx,
    sql`(${protocolEntries.registeredAt} at time zone 'Europe/Rome')::date = ${date}::date`,
    { full: options.full },
  );
  const csv = dailyRegisterCsv(
    entries.map((e) => ({
      ...e,
      registeredAt: new Date(e.registeredAt),
      cancelledAt: e.cancellation ? new Date(e.cancellation.cancelledAt) : null,
      cancellationReason: e.cancellation?.reason ?? null,
    })),
  );
  const sha256 = createHash('sha256').update(csv, 'utf8').digest('hex');
  return { entries, csv, sha256 };
}

/**
 * The entries matching `where`, in order. A reserved entry keeps its number, date, direction and
 * class for every reader; its correspondent, subject and document only for who may read it.
 */
async function entriesWhere(
  tx: TenantTransaction,
  ctx: SchoolContext,
  where: SQL | undefined,
  options: { full?: boolean; segnaturaXml?: boolean } = {},
) {
  const rows = await tx
    .select({
      e: protocolEntries,
      c: protocolClasses,
      by: users.displayName,
      em: {
        number: protocolEmergencyEntries.number,
        year: protocolEmergencyEntries.year,
        prefix: protocolEmergencyRegisters.prefix,
        numbering: protocolEmergencyRegisters.numbering,
        registerNumber: protocolEmergencyRegisters.number,
      },
    })
    .from(protocolEntries)
    .innerJoin(protocolClasses, eq(protocolClasses.id, protocolEntries.classId))
    .innerJoin(users, eq(users.id, protocolEntries.registeredBy))
    .leftJoin(
      protocolEmergencyEntries,
      eq(protocolEmergencyEntries.id, protocolEntries.emergencyEntryId),
    )
    .leftJoin(
      protocolEmergencyRegisters,
      eq(protocolEmergencyRegisters.id, protocolEmergencyEntries.registerId),
    )
    .where(where)
    .orderBy(asc(protocolEntries.year), asc(protocolEntries.number));
  return rows.map(({ e, c, by, em }): ProtocolEntry => {
    const open = options.full || mayReadReserved(ctx, e);
    // The stamp in every list; the XML, which carries subject and fingerprint, only in the detail
    // and with what the reader may see of a reserved entry.
    const { segnatura, segnaturaXml } = segnaturaOf(entryCodes(e), {
      number: e.number,
      registeredAt: e.registeredAt,
      direction: e.direction,
      subject: open ? e.subject : RESERVED,
      classificationCode: c.code,
      documentSha256: open ? e.documentSha256 : null,
    });
    return {
      ...(options.segnaturaXml ? { segnaturaXml } : {}),
      segnatura,
      id: e.id,
      number: e.number,
      year: e.year,
      signature: protocolSignature(e.number, e.year),
      registeredAt: e.registeredAt.toISOString(),
      documentSha256: open ? e.documentSha256 : null,
      direction: e.direction,
      correspondent: open ? e.correspondent : RESERVED,
      subject: open ? e.subject : RESERVED,
      classId: e.classId,
      classificationCode: c.code,
      classificationTitle: c.title,
      senderReference: open ? e.senderReference : null,
      senderDate: open ? e.senderDate : null,
      documentAttachmentId: open ? e.documentAttachmentId : null,
      circularId: e.circularId,
      registeredBy: e.registeredBy,
      registeredByName: by,
      reserved: e.reserved,
      cancellation: cancellationOf(e),
      cancellationAuthorization: e.cancellationAuthorization,
      emergencySignature:
        em?.number != null && em.prefix != null
          ? emergencySignature({
              prefix: em.prefix,
              numbering: em.numbering as EmergencyNumbering,
              registerNumber: em.registerNumber ?? 0,
              number: em.number,
              year: em.year ?? e.year,
            })
          : null,
    };
  });
}

/** The active classes of the titolario, by code. */
async function activeClasses(tx: TenantTransaction): Promise<Map<string, string>> {
  const rows = await tx
    .select({ id: protocolClasses.id, code: protocolClasses.code })
    .from(protocolClasses)
    .where(isNull(protocolClasses.cancelledAt));
  return new Map(rows.map((r) => [r.code, r.id]));
}

export function requireReader(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'protocol.register') && !hasCapability(ctx, 'protocol.cancel'))
    throw forbidden(
      'protocol_access_required',
      'Il protocollo lo vedono la segreteria e la presidenza.',
    );
}

/** Who answers for the protocol service: the principal and the DSGA. */
function requireResponsible(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'protocol.cancel'))
    throw forbidden(
      'protocol_cancel_required',
      'Annulla e tiene il titolario il responsabile del protocollo: il dirigente o il DSGA.',
    );
}
