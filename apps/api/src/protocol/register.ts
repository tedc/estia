import type { RegisteredProtocolEntry, RegisterProtocolEntry } from '@registro/contracts';
import {
  attachments,
  communications,
  memberships,
  protocolClasses,
  protocolEntries,
  type TenantTransaction,
} from '@registro/db';
import { newId, protocolSignature, protocolYearOf } from '@registro/domain';
import { and, eq, inArray, isNull, max, sql } from 'drizzle-orm';
import { requireOwnerAccess } from '../attachments/owner-access';
import { todayInItaly } from '../common/access';
import { notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { segnaturaCodesOf } from '../school-settings/criteria';
import { segnaturaOf } from './segnatura';

/**
 * Registers a document in the protocol, inside the caller's transaction: the next number of the
 * calendar year (DPR 445/2000, art. 57), gapless because it is read and taken under a lock per
 * school and year and committed with the caller's act. It checks the data, not who registers:
 * the endpoint wants `protocol.register`; another use case (an application of the personnel,
 * protocolled when submitted) decides for itself, and writes its own audit line.
 */
export async function registerProtocolEntry(
  tx: TenantTransaction,
  ctx: SchoolContext,
  input: RegisterProtocolEntry,
  options: { emergencyEntryId?: string } = {},
): Promise<RegisteredProtocolEntry> {
  // An entry carried from the emergency register keeps the class it was given there, even if
  // the class was retired meanwhile.
  const [klass] = await tx
    .select({ id: protocolClasses.id, code: protocolClasses.code })
    .from(protocolClasses)
    .where(
      and(
        eq(protocolClasses.id, input.classId),
        options.emergencyEntryId ? undefined : isNull(protocolClasses.cancelledAt),
      ),
    );
  if (!klass)
    throw unprocessable(
      'unknown_protocol_class',
      'La classe del titolario non esiste o è ritirata.',
    );

  let documentSha256 = input.documentSha256 ?? null;
  if (input.documentAttachmentId) {
    const [file] = await tx
      .select()
      .from(attachments)
      .where(eq(attachments.id, input.documentAttachmentId));
    if (!file || file.cancelledAt) throw notFound('attachment_not_found', 'Allegato inesistente.');
    await requireOwnerAccess(tx, ctx, file.ownerKind, file.ownerId, 'read');
    documentSha256 = file.sha256;
  }

  if (input.circularId) {
    const [circular] = await tx
      .select({ number: communications.number })
      .from(communications)
      .where(eq(communications.id, input.circularId));
    if (!circular) throw notFound('communication_not_found', 'Comunicazione inesistente.');
    if (circular.number === null)
      throw unprocessable('circular_not_published', 'Si protocolla una circolare pubblicata.');
  }

  if (input.reserved && input.reservedFor?.length) {
    const members = await tx
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(inArray(memberships.userId, [...input.reservedFor]));
    if (new Set(members.map((m) => m.userId)).size !== new Set(input.reservedFor).size)
      throw unprocessable('reserved_for_unknown', 'Una persona indicata non è della scuola.');
  }

  // The time is read under the lock, so numbers follow the time of registration; at midnight of
  // 31 December the year may turn while waiting, and the lock of the new year is taken too.
  let year = protocolYearOf(todayInItaly());
  await lockYear(tx, ctx.schoolId, year);
  let registeredAt = new Date();
  if (protocolYearOf(todayInItaly(registeredAt)) !== year) {
    year = protocolYearOf(todayInItaly(registeredAt));
    await lockYear(tx, ctx.schoolId, year);
    registeredAt = new Date();
  }
  const [last] = await tx
    .select({ number: max(protocolEntries.number) })
    .from(protocolEntries)
    .where(eq(protocolEntries.year, year));
  const number = (last?.number ?? 0) + 1;
  const id = newId('protocolEntry');
  // The segnatura takes the codes the school has now, kept on the entry (PROT-7).
  const codes = await segnaturaCodesOf(tx);
  await tx.insert(protocolEntries).values({
    id,
    schoolId: ctx.schoolId,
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
    documentSha256,
    documentAttachmentId: input.documentAttachmentId ?? null,
    circularId: input.circularId ?? null,
    reserved: input.reserved ?? false,
    reservedFor: input.reserved ? [...new Set(input.reservedFor ?? [])] : [],
    emergencyEntryId: options.emergencyEntryId ?? null,
    segnaturaIpaCode: codes?.ipaCode ?? null,
    segnaturaAooCode: codes?.aooCode ?? null,
    segnaturaRegisterCode: codes?.registerCode ?? null,
  });
  const segnatura = segnaturaOf(codes, {
    number,
    registeredAt,
    direction: input.direction,
    subject: input.subject,
    classificationCode: klass.code,
    documentSha256,
  });
  return {
    id,
    number,
    year,
    signature: protocolSignature(number, year),
    registeredAt: registeredAt.toISOString(),
    documentSha256,
    ...segnatura,
  };
}

function lockYear(tx: TenantTransaction, schoolId: string, year: number) {
  return tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`protocol:${schoolId}:${year}`}))`);
}
