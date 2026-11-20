import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  ConfirmedMad,
  ConfirmMad,
  PublicMadForm,
  SubmitMad,
  SubmittedMad,
  UploadMadCurriculumQuery,
} from '@registro/contracts';
import {
  auditLog,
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
  type MadDayUsage,
  type MadDraftProblem,
  type MadLimitKind,
  madCurriculumMaxBytes,
  madLimitHit,
  madProtocolSubject,
  madRetainUntil,
  newId,
  protocolSignature,
  rolesWith,
} from '@registro/domain';
import {
  and,
  asc,
  count,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { publicSchool } from '../albo/public.service';
import { todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { ApiError, badRequest, notFound, unprocessable } from '../common/api-errors';
import { notify } from '../common/notify';
import { APP_CONFIG, DATABASE, STORAGE, VIRUS_SCANNER } from '../common/tokens';
import type { AppConfig } from '../config';
import { registerProtocolEntry } from '../protocol/register';
import { titolarioClass } from '../protocol/titolario';
import type { SchoolContext } from '../school-context/school-context';
import { isCurrentProtocolRegistrar, madLimitsOf, madPolicyOf } from '../school-settings/criteria';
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

const LIMIT_PROBLEMS: Record<MadLimitKind, string> = {
  submissions:
    'Oggi la scuola ha ricevuto tutte le messe a disposizione che accetta in un giorno: riprova domani.',
  upload_bytes:
    'Oggi la scuola ha ricevuto tutti i curricula che accetta in un giorno: riprova domani.',
  protocol_entries:
    'Oggi la scuola ha protocollato tutte le messe a disposizione che accetta in un giorno: apri di nuovo il collegamento domani, vale fino alla scadenza indicata nell’email.',
};

/** A daily cap of the school reached inside a transaction: rolled back, then told (SEC-12). */
class MadLimitReached extends Error {
  constructor(readonly limit: MadLimitKind) {
    super(`mad daily limit: ${limit}`);
  }
}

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
    const [policy, limits] = await withTenant(this.db, school.id, (tx) =>
      Promise.all([madPolicyOf(tx), madLimitsOf(tx)]),
    );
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
      maxCurriculumBytes: madCurriculumMaxBytes(limits, this.config.ATTACHMENT_MAX_BYTES),
    };
  }

  async submit(ministryCode: string, input: SubmitMad): Promise<SubmittedMad> {
    const school = await publicSchool(this.db, ministryCode);
    return this.capped(school.id, () =>
      this.actions.system(school.id, async (tx) => {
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
        await withinDailyLimit(tx, school.id, { kind: 'submission' });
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
      }),
    );
  }

  /**
   * The curriculum, once, before the confirmation, with the key the submission gave. It stays in
   * quarantine until the e-mail is confirmed (the office cannot open it) and is erased with the
   * offer if nobody confirms in time (SEC-12). The row is locked before the file is written, so
   * two uploads at once never leave a file nobody points to; a file whose row was not written
   * is deleted at once.
   */
  async uploadCurriculum(
    ministryCode: string,
    id: string,
    query: UploadMadCurriculumQuery,
    body: unknown,
  ): Promise<{ id: string }> {
    if (!Buffer.isBuffer(body))
      throw badRequest('binary_body_required', 'Invia il file come application/octet-stream.');
    const school = await publicSchool(this.db, ministryCode);
    // The cheap refusals first: a wrong key, a closed offer, before reading the file.
    const limits = await withTenant(this.db, school.id, async (tx) => {
      await uploadable(tx, id, query.key);
      return madLimitsOf(tx);
    });
    const check = checkUpload({
      bytes: body,
      filename: query.filename,
      maxBytes: madCurriculumMaxBytes(limits, this.config.ATTACHMENT_MAX_BYTES),
      allowedTypes: CURRICULUM_TYPES,
    });
    if (!check.ok) throw badRequest(check.reason, UPLOAD_PROBLEMS[check.reason]);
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
    let written = false;
    try {
      return await this.capped(school.id, () =>
        this.actions.system(school.id, async (tx) => {
          // The row first, then the school's count (the order `confirm` takes them in too).
          await uploadable(tx, id, query.key, { lock: true });
          await withinDailyLimit(tx, school.id, { kind: 'upload', bytes: body.length });
          await this.storage.put(storageKey, body, check.contentType);
          written = true;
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
        }),
      );
    } catch (error) {
      // The row does not point to the file (refused, or the transaction failed): no orphan.
      if (written) await this.storage.delete(storageKey).catch(() => undefined);
      throw error;
    }
  }

  /**
   * The link of the e-mail: the offer is protocolled (reserved: the number is in the register,
   * the content only for who reads reserved entries), kept for the school's months, and replaces
   * an earlier valid offer of the same codice fiscale. A second click shows the same receipt.
   */
  async confirm(ministryCode: string, id: string, input: ConfirmMad): Promise<ConfirmedMad> {
    return this.capped((await publicSchool(this.db, ministryCode)).id, () =>
      this.confirmOnce(ministryCode, id, input),
    );
  }

  private async confirmOnce(
    ministryCode: string,
    id: string,
    input: ConfirmMad,
  ): Promise<ConfirmedMad> {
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
      await withinDailyLimit(tx, school.id, { kind: 'confirmation' });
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
      // One valid offer per person: the earlier ones from the same address are replaced, kept
      // until their own time. Another address with the same codice fiscale replaces nothing
      // (SEC-12): both stay, the office sees them flagged, the earlier address is told.
      const earlier = and(
        eq(madApplications.taxCode, a.taxCode),
        ne(madApplications.id, id),
        isNotNull(madApplications.confirmedAt),
        isNull(madApplications.supersededAt),
        isNull(madApplications.erasedAt),
      );
      const superseded = await tx
        .update(madApplications)
        .set({ supersededAt: confirmedAt })
        .where(and(earlier, eq(madApplications.email, a.email)))
        .returning({ id: madApplications.id });
      const others = await tx
        .select({ id: madApplications.id })
        .from(madApplications)
        .where(
          and(earlier, ne(madApplications.email, a.email), isNull(madApplications.cancelledAt)),
        );
      // One notice per offer and day: many addresses reusing a codice fiscale never turn the
      // school's mail into a flood towards the earlier address (it is told, the office sees all).
      const toldToday = new Set(
        others.length
          ? (
              await tx
                .select({ id: madMails.applicationId })
                .from(madMails)
                .where(
                  and(
                    eq(madMails.kind, 'tax_code_reused'),
                    inArray(
                      madMails.applicationId,
                      others.map((o) => o.id),
                    ),
                    gte(madMails.createdAt, startOfItalianDay),
                  ),
                )
            ).map((m) => m.id)
          : [],
      );
      const toTell = others.filter((o) => !toldToday.has(o.id));
      if (toTell.length)
        await tx.insert(madMails).values(
          toTell.map((o) => ({
            id: newId('madMail'),
            schoolId: school.id,
            applicationId: o.id,
            kind: 'tax_code_reused',
          })),
        );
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
            sameTaxCodeOtherEmail: others.map((o) => o.id),
          },
        },
      };
    });
  }

  /**
   * Runs a step of the public form; when it goes beyond a daily cap of the school (rolled back),
   * the office of the personnel is told once that day, then the form gets a stable error.
   */
  private async capped<T>(schoolId: Id<'school'>, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof MadLimitReached)) throw error;
      await this.warnOffice(schoolId, error.limit).catch(() => undefined);
      throw new ApiError(
        HttpStatus.TOO_MANY_REQUESTS,
        'mad_daily_limit',
        LIMIT_PROBLEMS[error.limit],
      );
    }
  }

  /** One audit line and one notification to `staff.admin` per cap and day, never who wrote. */
  private warnOffice(schoolId: Id<'school'>, limit: MadLimitKind): Promise<void> {
    return withTenant(this.db, schoolId, async (tx) => {
      await lockPublicForm(tx, schoolId);
      const [told] = await tx
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, 'mad.daily_limit'),
            gte(auditLog.occurredAt, startOfItalianDay),
            sql`${auditLog.details}->>'limit' = ${limit}`,
          ),
        )
        .limit(1);
      if (told) return;
      const auditId = newId('audit');
      await tx.insert(auditLog).values({
        id: auditId,
        schoolId,
        actorId: null,
        actorKind: 'system',
        action: 'mad.daily_limit',
        targetId: schoolId,
        details: { limit },
      });
      const today = todayInItaly();
      const office = await tx
        .select({ userId: memberships.userId })
        .from(memberships)
        .where(
          and(
            inArray(memberships.role, [...rolesWith('staff.admin')]),
            or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
            or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
          ),
        );
      await notify(tx, '', schoolId, {
        kind: 'mad_limit',
        targetId: auditId,
        userIds: office.map((o) => o.userId),
      });
    });
  }
}

/** The start of today in Italy, as the database computes it. */
const startOfItalianDay = sql`(date_trunc('day', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome')`;

/** One step of the public form at a time per school: the daily counts stay exact. */
async function lockPublicForm(tx: TenantTransaction, schoolId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`mad:${schoolId}`}, 0))`);
}

/**
 * What the public form did today, from `audit_log` (only added to: an erased offer still
 * counts): submissions, bytes of curricula, confirmations (each one an automatic protocol entry).
 */
async function usageToday(tx: TenantTransaction): Promise<MadDayUsage> {
  const [row] = await tx
    .select({
      submissions: sql<string>`count(*) filter (where ${auditLog.action} = 'mad.submit')`,
      uploadBytes: sql<string>`coalesce(sum((${auditLog.details}->>'sizeBytes')::bigint) filter (where ${auditLog.action} = 'mad.curriculum_upload'), 0)`,
      protocolEntries: sql<string>`count(*) filter (where ${auditLog.action} = 'mad.confirm')`,
    })
    .from(auditLog)
    .where(
      and(
        inArray(auditLog.action, ['mad.submit', 'mad.curriculum_upload', 'mad.confirm']),
        gte(auditLog.occurredAt, startOfItalianDay),
      ),
    );
  return {
    submissions: Number(row?.submissions ?? 0),
    uploadBytes: Number(row?.uploadBytes ?? 0),
    protocolEntries: Number(row?.protocolEntries ?? 0),
  };
}

/** Throws `MadLimitReached` when the step goes beyond the school's daily cap (SEC-12). */
async function withinDailyLimit(
  tx: TenantTransaction,
  schoolId: string,
  step: Parameters<typeof madLimitHit>[2],
): Promise<void> {
  await lockPublicForm(tx, schoolId);
  const hit = madLimitHit(await usageToday(tx), await madLimitsOf(tx), step);
  if (hit) throw new MadLimitReached(hit);
}

/**
 * The offer still takes its curriculum: the key is right, not confirmed, none attached yet.
 * With `lock`, the row stays locked until the transaction ends (the file is written meanwhile).
 */
async function uploadable(
  tx: TenantTransaction,
  id: string,
  key: string,
  options: { lock?: boolean } = {},
) {
  const query = tx.select().from(madApplications).where(eq(madApplications.id, id));
  const [a] = options.lock ? await query.for('update') : await query;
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
