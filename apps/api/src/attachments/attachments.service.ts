import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  Attachment,
  AttachmentListQuery,
  CancelRequest,
  CreatedResponse,
  UploadAttachmentQuery,
} from '@registro/contracts';
import { attachments, type TenantTransaction } from '@registro/db';
import { ASSESSMENT_PAPER_TYPES, checkUpload, newId } from '@registro/domain';
import { and, asc, eq } from 'drizzle-orm';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { APP_CONFIG, STORAGE, VIRUS_SCANNER } from '../common/tokens';
import type { AppConfig } from '../config';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import type { FileStorage } from '../storage/storage';
import type { VirusScanner } from '../storage/virus-scanner';
import { requireOwnerAccess, SPECIAL_OWNER_KINDS, specialOwnerStudent } from './owner-access';

const REFUSALS = {
  empty: 'Il file è vuoto.',
  too_large: 'Il file supera la dimensione massima.',
  type_not_recognised: 'Tipo di file non riconosciuto dal contenuto.',
  type_not_allowed: 'Tipo di file non ammesso.',
} as const;

/**
 * Attachments of acts. The bytes go to the storage first (under a key made here), then the row
 * and the audit line in one transaction; downloads are audited too. The permission is the act's.
 */
@Injectable()
export class AttachmentsService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(STORAGE) private readonly storage: FileStorage,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(VIRUS_SCANNER) private readonly scanner: VirusScanner | null,
  ) {}

  async upload(
    ctx: SchoolContext,
    query: UploadAttachmentQuery,
    body: unknown,
  ): Promise<Attachment> {
    if (!Buffer.isBuffer(body))
      throw badRequest('binary_body_required', 'Invia il file come application/octet-stream.');
    const check = checkUpload({
      bytes: body,
      filename: query.filename,
      maxBytes: this.config.ATTACHMENT_MAX_BYTES,
      // The paper of a test may also be the composer's `.json` (PRV-1).
      ...(query.ownerKind === 'assessment' ? { allowedTypes: ASSESSMENT_PAPER_TYPES } : {}),
    });
    if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
    const sha256 = createHash('sha256').update(body).digest('hex');
    // Permission before writing any byte.
    await this.actions.read(ctx, (tx) =>
      requireOwnerAccess(tx, ctx, query.ownerKind, query.ownerId, 'write', { sha256 }),
    );
    // Scanned before any byte is stored; a scanner that fails refuses the file (never «clean»).
    if (this.scanner) {
      const scan = await this.scanner.scan(body).catch(() => null);
      if (!scan)
        throw unprocessable(
          'virus_scan_failed',
          'Non è stato possibile controllare il file: riprova.',
        );
      if (!scan.clean)
        throw unprocessable('file_infected', 'Il file contiene un virus e non è stato caricato.');
    }
    const id = newId('attachment');
    const storageKey = `${ctx.schoolId}/${id}`;
    await this.storage.put(storageKey, body, check.contentType);
    return this.actions.write(ctx, async (tx) => {
      await requireOwnerAccess(tx, ctx, query.ownerKind, query.ownerId, 'write', { sha256 });
      const [row] = await tx
        .insert(attachments)
        .values({
          id,
          schoolId: ctx.schoolId,
          ownerKind: query.ownerKind,
          ownerId: query.ownerId,
          filename: check.filename,
          contentType: check.contentType,
          sizeBytes: body.length,
          sha256,
          storageKey,
          uploadedBy: ctx.userId,
        })
        .returning();
      return {
        result: attachmentOf(row as typeof attachments.$inferSelect),
        record: {
          action: 'attachment.upload',
          targetId: id,
          details: {
            ownerKind: query.ownerKind,
            ownerId: query.ownerId,
            sha256,
            sizeBytes: body.length,
          },
        },
      };
    });
  }

  /** The files of an act; for plans and disciplinary measures every listing is traced (SEC-10). */
  list(ctx: SchoolContext, query: AttachmentListQuery): Promise<Attachment[]> {
    const rowsOf = async (tx: TenantTransaction) => {
      await requireOwnerAccess(tx, ctx, query.ownerKind, query.ownerId, 'read');
      const rows = await tx
        .select()
        .from(attachments)
        .where(
          and(eq(attachments.ownerKind, query.ownerKind), eq(attachments.ownerId, query.ownerId)),
        )
        .orderBy(asc(attachments.createdAt));
      return rows.map(attachmentOf);
    };
    if (!SPECIAL_OWNER_KINDS.has(query.ownerKind)) return this.actions.read(ctx, rowsOf);
    const owner = { ownerKind: query.ownerKind, ownerId: query.ownerId };
    const refusal = { action: 'attachment.list_refused', targetId: query.ownerId, details: owner };
    return this.actions.recordedRead(ctx, refusal, async (tx) => {
      const result = await rowsOf(tx);
      const studentId = await specialOwnerStudent(tx, query.ownerKind, query.ownerId);
      return {
        result,
        record: {
          action: 'attachment.list',
          targetId: query.ownerId,
          details: { ...owner, studentId, count: result.length },
        },
      };
    });
  }

  /** The bytes, for who may read the act; each download leaves an audit line. */
  async download(ctx: SchoolContext, id: string) {
    const refusal = { action: 'attachment.download_refused', targetId: id };
    const row = await this.actions.recordedRead(ctx, refusal, async (tx) => {
      const [found] = await tx.select().from(attachments).where(eq(attachments.id, id));
      if (!found) throw notFound('attachment_not_found', 'Allegato inesistente.');
      await requireOwnerAccess(tx, ctx, found.ownerKind, found.ownerId, 'read');
      if (found.cancelledAt) throw notFound('attachment_not_found', 'Allegato ritirato.');
      const studentId = SPECIAL_OWNER_KINDS.has(found.ownerKind)
        ? await specialOwnerStudent(tx, found.ownerKind, found.ownerId)
        : null;
      return {
        result: found,
        record: {
          action: 'attachment.download',
          targetId: id,
          ...(studentId ? { details: { ownerKind: found.ownerKind, studentId } } : {}),
        },
      };
    });
    return { row, body: await this.storage.get(row.storageKey) };
  }

  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [found] = await tx.select().from(attachments).where(eq(attachments.id, id));
      if (!found) throw notFound('attachment_not_found', 'Allegato inesistente.');
      await requireOwnerAccess(tx, ctx, found.ownerKind, found.ownerId, 'write');
      await tx
        .update(attachments)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(attachments.id, id));
      return {
        result: { id },
        record: { action: 'attachment.withdraw', targetId: id, details: input },
      };
    });
  }
}

function attachmentOf(row: typeof attachments.$inferSelect): Attachment {
  return {
    id: row.id,
    ownerKind: row.ownerKind,
    ownerId: row.ownerId,
    filename: row.filename,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    uploadedBy: row.uploadedBy,
    uploadedAt: row.createdAt.toISOString(),
    cancellation: cancellationOf(row),
  };
}
