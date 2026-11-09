import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  ConfirmedMad,
  ConfirmMad,
  PublicMadForm,
  SubmitMad,
  SubmittedMad,
  UploadMadCurriculumQuery,
} from '@registro/contracts';
import {
  type Database,
  madApplications,
  madMails,
  memberships,
  protocolEntries,
  type TenantTransaction,
  withTenant,
} from '@registro/db';
import {
  checkMadDraft,
  checkUpload,
  type Id,
  type MadDraftProblem,
  madProtocolSubject,
  madRetainUntil,
  newId,
  protocolSignature,
} from '@registro/domain';
import { and, asc, count, eq, gt, gte, isNotNull, isNull, lte, ne, or } from 'drizzle-orm';
import { publicSchool } from '../albo/public.service';
import { todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { APP_CONFIG, DATABASE, STORAGE, VIRUS_SCANNER } from '../common/tokens';
import type { AppConfig } from '../config';
import { registerProtocolEntry } from '../protocol/register';
import { titolarioClass } from '../protocol/titolario';
import type { SchoolContext } from '../school-context/school-context';
import { isCurrentProtocolRegistrar, madPolicyOf } from '../school-settings/criteria';
import type { FileStorage } from '../storage/storage';
import type { VirusScanner } from '../storage/virus-scanner';

/** The curriculum: a document, not an image or a spreadsheet. */
const CURRICULUM_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.oasis.opendocument.text',
] as const;

/** Offers waiting for the confirmation of one address: more is a loop or a robot. */
const MAX_PENDING_PER_EMAIL = 3;

const DRAFT_PROBLEMS: Record<MadDraftProblem, string> = {
  mad_closed: 'La scuola in questo momento non riceve messe a disposizione.',
  looks_automated: 'Il modulo non è stato compilato da una persona.',
  name_missing: 'Scrivi nome e cognome.',
  tax_code_invalid: 'Il codice fiscale non è valido.',
  email_invalid: 'L’indirizzo email non è valido.',
  phone_required: 'La scuola chiede un numero di telefono.',
  phone_invalid: 'Il numero di telefono non è valido.',
  birth_date_required: 'La scuola chiede la data di nascita.',
  posts_missing: 'Indica almeno una classe di concorso o un profilo.',
  post_invalid:
    'Una classe di concorso o un profilo non è scritto bene (per esempio A-12, ADSS, CS).',
  qualifications_missing: 'Scrivi i titoli che hai.',
  declaration_required: 'Serve la dichiarazione per inviare la messa a disposizione.',
  privacy_required: 'Serve la presa visione dell’informativa sulla privacy.',
};

const UPLOAD_PROBLEMS = {
  empty: 'Il file è vuoto.',
  too_large: 'Il curriculum supera la dimensione massima.',
  type_not_recognised: 'Tipo di file non riconosciuto dal contenuto.',
  type_not_allowed: 'Il curriculum va in PDF, Word (.docx) o OpenDocument (.odt).',
} as const;

const linkInvalid = () =>
  notFound('mad_link_invalid', 'Il collegamento non è valido: controlla l’email della scuola.');

export function secretHash(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

function sameHash(a: string | null, secret: string): boolean {
  if (!a) return false;
  const b = secretHash(secret);
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/**
 * Messe a disposizione from the public form (PERS-10), without signing in: the school is found by
 * its codice meccanografico, every write is the system's (`actorKind: 'system'`, no actor) under
 * the tenant policies of that school. The browser keeps a key to attach the curriculum; the e-mail
 * brings the link to confirm, and the confirmation gives the protocol number. Rate limited per
 * address like every public route (`main.ts`); a hidden field and a cap per e-mail keep robots off.
 */
@Injectable()
export class MadPublicService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(DATABASE) private readonly db: Database,
    @Inject(STORAGE) private readonly storage: FileStorage,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(VIRUS_SCANNER) private readonly scanner: VirusScanner | null,
  ) {}

  async form(ministryCode: string): Promise<PublicMadForm> {
    const school = await publicSchool(this.db, ministryCode);
    const policy = await withTenant(this.db, school.id, (tx) => madPolicyOf(tx));
    return {
      school: { name: school.name, ministryCode: school.ministryCode },
      open: policy.open,
      curriculumRequired: policy.curriculumRequired,
      phoneRequired: policy.phoneRequired,
      birthDateRequired: policy.birthDateRequired,
      retentionMonths: policy.retentionMonths,
      confirmHours: policy.confirmHours,
      privacyNotice: policy.privacyNotice,
      declaration: policy.declaration,
      maxCurriculumBytes: this.config.ATTACHMENT_MAX_BYTES,
    };
  }

  async submit(ministryCode: string, input: SubmitMad): Promise<SubmittedMad> {
    const school = await publicSchool(this.db, ministryCode);
    return this.actions.system(school.id, async (tx) => {
      const policy = await madPolicyOf(tx);
      const check = checkMadDraft({ ...input, honeypot: input.website }, policy);
      if (!check.ok)
        throw (check.reason === 'mad_closed' ? unprocessable : badRequest)(
          check.reason,
          DRAFT_PROBLEMS[check.reason],
        );
      const now = new Date();
      const [pending] = await tx
        .select({ n: count() })
        .from(madApplications)
        .where(
          and(
            eq(madApplications.email, check.value.email),
            isNull(madApplications.confirmedAt),
            isNull(madApplications.erasedAt),
            gt(madApplications.confirmBy, now),
          ),
        );
      if ((pending?.n ?? 0) >= MAX_PENDING_PER_EMAIL)
        throw unprocessable(
          'mad_too_many_pending',
          'Ci sono già messe a disposizione da confermare per questo indirizzo: apri l’email della scuola.',
        );
      const id = newId('madApplication');
      const uploadKey = randomBytes(32).toString('base64url');
      const confirmBy = new Date(now.getTime() + policy.confirmHours * 3_600_000);
      await tx.insert(madApplications).values({
        id,
        schoolId: school.id,
        ...check.value,
        qualifications: input.qualifications,
        experience: input.experience?.trim() ? input.experience.trim() : null,
        declarationText: policy.declaration,
        privacyNoticeText: policy.privacyNotice,
        uploadKeyHash: secretHash(uploadKey),
        confirmBy,
      });
      await tx.insert(madMails).values({
        id: newId('madMail'),
        schoolId: school.id,
        applicationId: id,
        kind: 'confirmation',
      });
      return {
        result: { id, uploadKey, confirmBy: confirmBy.toISOString() },
        // Never the person in the audit details: the row has them, and it is erased in time.
        record: { action: 'mad.submit', targetId: id, details: { posts: check.value.posts } },
      };
    });
  }

  /** The curriculum, once, before the confirmation, with the key the submission gave. */
  async uploadCurriculum(
    ministryCode: string,
    id: string,
    query: UploadMadCurriculumQuery,
    body: unknown,
  ): Promise<{ id: string }> {
    if (!Buffer.isBuffer(body))
      throw badRequest('binary_body_required', 'Invia il file come application/octet-stream.');
    const school = await publicSchool(this.db, ministryCode);
    const check = checkUpload({
      bytes: body,
      filename: query.filename,
      maxBytes: this.config.ATTACHMENT_MAX_BYTES,
      allowedTypes: CURRICULUM_TYPES,
    });
    if (!check.ok) throw badRequest(check.reason, UPLOAD_PROBLEMS[check.reason]);
    await withTenant(this.db, school.id, (tx) => uploadable(tx, id, query.key));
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
    const sha256 = createHash('sha256').update(body).digest('hex');
    const storageKey = `${school.id}/${newId('madApplication')}`;
    await this.storage.put(storageKey, body, check.contentType);
    return this.actions.system(school.id, async (tx) => {
      await uploadable(tx, id, query.key);
      await tx
        .update(madApplications)
        .set({
          cvFilename: check.filename,
          cvContentType: check.contentType,
          cvSizeBytes: body.length,
          cvSha256: sha256,
          cvStorageKey: storageKey,
        })
        .where(eq(madApplications.id, id));
      return {
        result: { id },
        record: {
          action: 'mad.curriculum_upload',
          targetId: id,
          details: { sha256, sizeBytes: body.length },
        },
      };
    });
  }

  /**
   * The link of the e-mail: the offer is protocolled (reserved: the number is in the register,
   * the content only for who reads reserved entries), kept for the school's months, and replaces
   * an earlier valid offer of the same codice fiscale. A second click shows the same receipt.
   */
  async confirm(ministryCode: string, id: string, input: ConfirmMad): Promise<ConfirmedMad> {
    const school = await publicSchool(this.db, ministryCode);
    const done = await withTenant(this.db, school.id, async (tx) => {
      const [row] = await tx
        .select({ a: madApplications, p: protocolEntries })
        .from(madApplications)
        .leftJoin(protocolEntries, eq(protocolEntries.id, madApplications.protocolEntryId))
        .where(eq(madApplications.id, id));
      if (!row || row.a.erasedAt || !sameHash(row.a.confirmTokenHash, input.token))
        throw linkInvalid();
      return row.a.confirmedAt && row.p && row.a.retainUntil
        ? {
            protocolSignature: protocolSignature(row.p.number, row.p.year),
            registeredAt: row.p.registeredAt.toISOString(),
            retainUntil: row.a.retainUntil,
          }
        : null;
    });
    if (done) return done;
    return this.actions.system(school.id, async (tx) => {
      const [a] = await tx
        .select()
        .from(madApplications)
        .where(eq(madApplications.id, id))
        .for('update');
      if (!a || a.erasedAt || !sameHash(a.confirmTokenHash, input.token)) throw linkInvalid();
      if (a.cancelledAt)
        throw unprocessable('mad_cancelled', 'La scuola ha annullato questa messa a disposizione.');
      if (a.confirmedAt && a.protocolEntryId && a.retainUntil) {
        // Two clicks at once: the second waited for the first and shows the same receipt.
        const [p] = await tx
          .select()
          .from(protocolEntries)
          .where(eq(protocolEntries.id, a.protocolEntryId));
        if (!p) throw linkInvalid();
        return {
          result: {
            protocolSignature: protocolSignature(p.number, p.year),
            registeredAt: p.registeredAt.toISOString(),
            retainUntil: a.retainUntil,
          },
          record: { action: 'mad.confirm_repeated', targetId: id },
        };
      }
      if (new Date() > a.confirmBy)
        throw unprocessable(
          'mad_confirmation_expired',
          'Il tempo per confermare è passato: compila di nuovo il modulo.',
        );
      const policy = await madPolicyOf(tx);
      if (policy.curriculumRequired && !a.cvStorageKey)
        throw unprocessable(
          'mad_curriculum_missing',
          'Manca il curriculum: la scuola lo chiede. Compila di nuovo il modulo allegandolo.',
        );
      const registrar = await registrarOf(tx, school.id, policy.registrarId);
      const classId = await titolarioClass(
        tx,
        registrar,
        policy.protocolClassCode,
        'Messe a disposizione',
      );
      const entry = await registerProtocolEntry(tx, registrar, {
        direction: 'incoming',
        correspondent: `${a.givenName} ${a.familyName}`,
        subject: madProtocolSubject(a.posts),
        classId,
        ...(a.cvSha256 ? { documentSha256: a.cvSha256 } : {}),
        // About one person: the content only for who reads reserved entries.
        reserved: true,
        reservedFor: [],
      });
      const today = todayInItaly();
      const retainUntil = madRetainUntil(today, policy.retentionMonths);
      const confirmedAt = new Date();
      await tx
        .update(madApplications)
        .set({ confirmedAt, protocolEntryId: entry.id, retainUntil })
        .where(eq(madApplications.id, id));
      // One valid offer per person: the earlier ones are replaced, kept until their own time.
      const superseded = await tx
        .update(madApplications)
        .set({ supersededAt: confirmedAt })
        .where(
          and(
            eq(madApplications.taxCode, a.taxCode),
            ne(madApplications.id, id),
            isNotNull(madApplications.confirmedAt),
            isNull(madApplications.supersededAt),
            isNull(madApplications.erasedAt),
          ),
        )
        .returning({ id: madApplications.id });
      await tx.insert(madMails).values({
        id: newId('madMail'),
        schoolId: school.id,
        applicationId: id,
        kind: 'receipt',
      });
      return {
        result: {
          protocolSignature: entry.signature,
          registeredAt: entry.registeredAt,
          retainUntil,
        },
        record: {
          action: 'mad.confirm',
          targetId: id,
          details: {
            protocolEntryId: entry.id,
            retainUntil,
            superseded: superseded.map((s) => s.id),
          },
        },
      };
    });
  }
}

/** The offer still takes its curriculum: the key is right, not confirmed, none attached yet. */
async function uploadable(tx: TenantTransaction, id: string, key: string) {
  const [a] = await tx.select().from(madApplications).where(eq(madApplications.id, id));
  if (!a || a.erasedAt || a.cancelledAt || !sameHash(a.uploadKeyHash, key)) throw linkInvalid();
  if (a.confirmedAt || new Date() > a.confirmBy)
    throw unprocessable('mad_closed_for_upload', 'Il curriculum si allega prima di confermare.');
  if (a.cvStorageKey)
    throw unprocessable('mad_curriculum_already', 'Il curriculum è già allegato.');
}

/**
 * Who the automatic protocol entry is registered for: the person the school chose while they
 * still keep the protocol, or else the principal in office. The entry is the system's act, audited with `actorKind: 'system'`.
 */
async function registrarOf(
  tx: TenantTransaction,
  schoolId: Id<'school'>,
  chosen: string | null,
): Promise<SchoolContext> {
  const today = todayInItaly();
  // The chosen person only while they still keep the protocol; otherwise the principal in office.
  const current = chosen && (await isCurrentProtocolRegistrar(tx, chosen, today));
  const [found] =
    current && chosen
      ? [{ userId: chosen }]
      : await tx
          .select({ userId: memberships.userId })
          .from(memberships)
          .where(
            and(
              eq(memberships.role, 'principal'),
              or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
              or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
            ),
          )
          .orderBy(asc(memberships.createdAt))
          .limit(1);
  if (!found)
    throw unprocessable(
      'mad_registrar_missing',
      'La scuola non può protocollare ora la messa a disposizione: riprova più tardi.',
    );
  return {
    userId: found.userId as Id<'user'>,
    schoolId,
    signInMethod: 'password',
    roles: [],
    effectiveRoles: [],
  };
}
