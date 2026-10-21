import { Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  FileProtocolEntry,
  OpenProtocolFile,
  ProtocolFile,
} from '@registro/contracts';
import {
  protocolClasses,
  protocolEntries,
  protocolFileEntries,
  protocolFiles,
  type TenantTransaction,
} from '@registro/db';
import { newId, protocolSignature, protocolYearOf } from '@registro/domain';
import { and, asc, eq, isNull, max, sql } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { mayReadReserved } from './reserved';

const RESERVED = 'Riservato';

/**
 * Fascicoli (DPR 445/2000, art. 64): the documents of one matter, on a class of the titolario,
 * numbered per class and year without gaps. Who registers the protocol opens, fills and closes
 * them; a closed fascicolo takes nothing more.
 */
@Injectable()
export class ProtocolFilesService {
  constructor(private readonly actions: SchoolActions) {}

  open(ctx: SchoolContext, input: OpenProtocolFile): Promise<CreatedResponse> {
    requireRegistrar(ctx);
    const id = newId('protocolFile');
    return this.actions.write(ctx, async (tx) => {
      const [klass] = await tx
        .select()
        .from(protocolClasses)
        .where(and(eq(protocolClasses.id, input.classId), isNull(protocolClasses.cancelledAt)));
      if (!klass)
        throw unprocessable(
          'unknown_protocol_class',
          'La classe del titolario non esiste o è ritirata.',
        );
      const year = protocolYearOf(todayInItaly());
      // Numbered per class and year under a lock, read after it: no holes, no duplicates.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`protocol_files:${klass.id}:${year}`}))`,
      );
      const [last] = await tx
        .select({ number: max(protocolFiles.number) })
        .from(protocolFiles)
        .where(and(eq(protocolFiles.classId, klass.id), eq(protocolFiles.year, year)));
      await tx.insert(protocolFiles).values({
        id,
        schoolId: ctx.schoolId,
        classId: klass.id,
        year,
        number: (last?.number ?? 0) + 1,
        subject: input.subject,
        openedBy: ctx.userId,
      });
      return { result: { id }, record: { action: 'protocol_file.open', targetId: id } };
    });
  }

  addEntry(ctx: SchoolContext, fileId: string, input: FileProtocolEntry): Promise<CreatedResponse> {
    requireRegistrar(ctx);
    const id = newId('protocolFileEntry');
    return this.actions.write(ctx, async (tx) => {
      const file = await fileOf(tx, fileId);
      if (file.closedAt) throw unprocessable('file_closed', 'Il fascicolo è chiuso.');
      const [entry] = await tx
        .select()
        .from(protocolEntries)
        .where(eq(protocolEntries.id, input.entryId));
      if (!entry) throw notFound('protocol_entry_not_found', 'Registrazione inesistente.');
      if (entry.cancelledAt)
        throw unprocessable('protocol_entry_cancelled', 'La registrazione è stata annullata.');
      await tx.insert(protocolFileEntries).values({
        id,
        schoolId: ctx.schoolId,
        fileId,
        entryId: entry.id,
        addedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'protocol_file.add', targetId: fileId, details: { entryId: entry.id } },
      };
    });
  }

  close(ctx: SchoolContext, fileId: string): Promise<CreatedResponse> {
    requireRegistrar(ctx);
    return this.actions.write(ctx, async (tx) => {
      const file = await fileOf(tx, fileId);
      if (file.closedAt) throw unprocessable('file_closed', 'Il fascicolo è chiuso.');
      await tx
        .update(protocolFiles)
        .set({ closedAt: new Date(), closedBy: ctx.userId })
        .where(eq(protocolFiles.id, fileId));
      return {
        result: { id: fileId },
        record: { action: 'protocol_file.close', targetId: fileId },
      };
    });
  }

  /** A fascicolo with its entries; a reserved entry shows its number, not its subject. */
  get(ctx: SchoolContext, fileId: string): Promise<ProtocolFile> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      const file = await fileOf(tx, fileId);
      const [klass] = await tx
        .select({ code: protocolClasses.code })
        .from(protocolClasses)
        .where(eq(protocolClasses.id, file.classId));
      const links = await tx
        .select({ link: protocolFileEntries, entry: protocolEntries })
        .from(protocolFileEntries)
        .innerJoin(protocolEntries, eq(protocolEntries.id, protocolFileEntries.entryId))
        .where(and(eq(protocolFileEntries.fileId, fileId), isNull(protocolFileEntries.cancelledAt)))
        .orderBy(asc(protocolEntries.year), asc(protocolEntries.number));
      const code = klass?.code ?? '';
      return {
        id: file.id,
        classId: file.classId,
        classificationCode: code,
        year: file.year,
        number: file.number,
        signature: `${code}/${file.year}/${file.number}`,
        subject: file.subject,
        closedAt: file.closedAt?.toISOString() ?? null,
        entries: links.map(({ link, entry }) => ({
          linkId: link.id,
          entryId: entry.id,
          signature: protocolSignature(entry.number, entry.year),
          subject: mayReadReserved(ctx, entry) ? entry.subject : RESERVED,
        })),
      };
    });
  }
}

async function fileOf(tx: TenantTransaction, id: string) {
  const [file] = await tx.select().from(protocolFiles).where(eq(protocolFiles.id, id));
  if (!file) throw notFound('protocol_file_not_found', 'Fascicolo inesistente.');
  return file;
}

function requireRegistrar(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'protocol.register'))
    throw forbidden('protocol_register_required', 'Protocolla la segreteria o la presidenza.');
}

function requireReader(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'protocol.register') && !hasCapability(ctx, 'protocol.cancel'))
    throw forbidden(
      'protocol_access_required',
      'Il protocollo lo vedono la segreteria e la presidenza.',
    );
}
