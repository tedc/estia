import { randomBytes } from 'node:crypto';
import {
  auditLog,
  type Database,
  madApplications,
  madConvocations,
  madMails,
  protocolEntries,
  schools,
  withTenant,
} from '@registro/db';
import { type Id, madDueForErasure, newId, protocolSignature } from '@registro/domain';
import { and, asc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { clockInItaly, todayInItaly } from '../common/access';
import type { AppConfig } from '../config';
import { secretHash } from '../staff-hiring/mad-public.service';
import { MAX_ATTEMPTS } from './deliver';
import { type MailMessage, sendMail } from './smtp';

/** One e-mail to a person who offered to work: they have no account, the address is the offer's. */
export type MadMailer = (message: MailMessage) => Promise<void>;

const EMPLOYMENT: Record<string, string> = {
  short_term: 'supplenza breve e saltuaria',
  fixed_term_june: 'supplenza fino al termine delle attività didattiche (30 giugno)',
  fixed_term_august: 'supplenza annuale (31 agosto)',
  permanent: 'contratto a tempo indeterminato',
  other: 'supplenza',
};

const italianDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** The link to confirm: the offer and a fresh token, valid until the deadline of the offer. */
export function madConfirmationMail(c: {
  schoolName: string;
  link: string;
  confirmBy: Date;
}): Omit<MailMessage, 'to'> {
  return {
    subject: `Conferma la messa a disposizione: ${c.schoolName}`,
    text: [
      'Gentile candidata, gentile candidato,',
      '',
      `per inviare la messa a disposizione alla scuola ${c.schoolName} conferma il tuo indirizzo da qui:`,
      '',
      c.link,
      '',
      `Il collegamento vale fino alle ${clockInItaly(c.confirmBy)} del ${italianDate(todayInItaly(c.confirmBy))}. Alla conferma ricevi il numero di protocollo.`,
      '',
      'Se non hai compilato tu il modulo, ignora questo messaggio: i dati saranno cancellati.',
    ].join('\n'),
  };
}

export function madReceiptMail(c: {
  schoolName: string;
  signature: string;
  posts: readonly string[];
  retainUntil: string;
}): Omit<MailMessage, 'to'> {
  return {
    subject: `Messa a disposizione protocollata: ${c.schoolName}`,
    text: [
      `La scuola ${c.schoolName} ha ricevuto la tua messa a disposizione per ${c.posts.join(', ')}.`,
      '',
      `Protocollo n. ${c.signature}.`,
      `Resta valida fino al ${italianDate(c.retainUntil)}; dopo i dati sono cancellati.`,
      '',
      'Una nuova messa a disposizione inviata alla stessa scuola sostituisce questa.',
    ].join('\n'),
  };
}

/** A convocation: the post, never why it is open (the reason can name the absent person). */
export function madConvocationMail(c: {
  schoolName: string;
  displayName: string;
  post: string;
  employmentKind: string;
  weeklyMinutes: number;
  startsOn: string;
  endsOn: string;
  respondBy: Date;
}): Omit<MailMessage, 'to'> {
  const hours = c.weeklyMinutes / 60;
  return {
    subject: `Convocazione per una supplenza: ${c.schoolName}`,
    text: [
      `Gentile ${c.displayName},`,
      '',
      `la scuola ${c.schoolName} la convoca dalla sua messa a disposizione per ${c.post}:`,
      '',
      `- ${EMPLOYMENT[c.employmentKind] ?? 'supplenza'}`,
      `- ${Number.isInteger(hours) ? hours : hours.toFixed(1).replace('.', ',')} ore settimanali`,
      `- dal ${italianDate(c.startsOn)} al ${italianDate(c.endsOn)}`,
      '',
      `Risponda alla scuola entro le ${clockInItaly(c.respondBy)} del ${italianDate(todayInItaly(c.respondBy))}, accettando o rinunciando.`,
      '',
      'Se non aspettava questo messaggio, lo segnali alla scuola.',
    ].join('\n'),
  };
}

/**
 * Sends the e-mails of the offers waiting, school by school inside `withTenant()`, rows taken
 * with `FOR UPDATE SKIP LOCKED` (never twice). The confirmation token is made here, at sending,
 * and only its hash is stored. An offer erased or annulled, or already confirmed, gets no
 * confirmation; after MAX_ATTEMPTS a mail is `failed`.
 */
export async function deliverMadMails(
  db: Database,
  send: MadMailer,
  webOrigin: string,
  options: { batch?: number; onlySchools?: readonly string[] } = {},
): Promise<{ sent: number; failed: number; retried: number; skipped: number }> {
  const report = { sent: 0, failed: 0, retried: 0, skipped: 0 };
  const ids = (
    await db.execute<{ id: string }>(sql`select registro_schools_with_pending_mad_mails() as id`)
  ).rows
    .map((r) => r.id)
    .filter((id) => !options.onlySchools || options.onlySchools.includes(id));
  for (const schoolId of ids)
    await withTenant(db, schoolId as Id<'school'>, async (tx) => {
      const [school] = await tx
        .select({ name: schools.name, code: schools.ministryCode })
        .from(schools);
      const rows = await tx
        .select({ m: madMails, a: madApplications, c: madConvocations, p: protocolEntries })
        .from(madMails)
        .innerJoin(madApplications, eq(madApplications.id, madMails.applicationId))
        .leftJoin(madConvocations, eq(madConvocations.id, madMails.convocationId))
        .leftJoin(protocolEntries, eq(protocolEntries.id, madApplications.protocolEntryId))
        .where(eq(madMails.status, 'pending'))
        .orderBy(asc(madMails.createdAt))
        .limit(options.batch ?? 100)
        .for('update', { of: madMails, skipLocked: true });
      const schoolName = school?.name ?? 'della scuola';
      for (const { m, a, c, p } of rows) {
        const now = new Date();
        let message: Omit<MailMessage, 'to'> | null = null;
        let token: string | null = null;
        if (a.erasedAt || a.cancelledAt) message = null;
        else if (m.kind === 'confirmation' && !a.confirmedAt && now <= a.confirmBy) {
          token = randomBytes(32).toString('base64url');
          const link = `${webOrigin}/scuole/${encodeURIComponent(school?.code ?? '')}/mad/conferma?d=${a.id}&t=${token}`;
          message = madConfirmationMail({ schoolName, link, confirmBy: a.confirmBy });
        } else if (m.kind === 'receipt' && p && a.retainUntil)
          message = madReceiptMail({
            schoolName,
            signature: protocolSignature(p.number, p.year),
            posts: a.posts,
            retainUntil: a.retainUntil,
          });
        else if (m.kind === 'convocation' && c && !c.cancelledAt)
          message = madConvocationMail({
            schoolName,
            displayName: `${a.givenName} ${a.familyName}`,
            post: c.post,
            employmentKind: c.employmentKind,
            weeklyMinutes: c.weeklyMinutes,
            startsOn: c.startsOn,
            endsOn: c.endsOn,
            respondBy: c.respondBy,
          });
        if (!message) {
          // Nothing to say any more: kept as not delivered, never sent late.
          await tx.update(madMails).set({ status: 'failed' }).where(eq(madMails.id, m.id));
          report.skipped++;
          continue;
        }
        try {
          await send({ to: a.email, ...message });
          if (token)
            await tx
              .update(madApplications)
              .set({ confirmTokenHash: secretHash(token) })
              .where(eq(madApplications.id, a.id));
          await tx
            .update(madMails)
            .set({ status: 'sent', sentAt: new Date(), attempts: m.attempts + 1 })
            .where(eq(madMails.id, m.id));
          report.sent++;
        } catch {
          const attempts = m.attempts + 1;
          const failed = attempts >= MAX_ATTEMPTS;
          await tx
            .update(madMails)
            .set({ status: failed ? 'failed' : 'pending', attempts })
            .where(eq(madMails.id, m.id));
          if (failed) report.failed++;
          else report.retried++;
        }
      }
    });
  return report;
}

/**
 * Erases the personal data of the offers due (PERS-10): not confirmed in time, or past the
 * months the school keeps them. The row stays with its posts and protocol entry; the curriculum is
 * no longer reachable. Each erasure is in audit_log as the system's, without the person.
 */
export async function eraseDueMad(
  db: Database,
  options: { now?: Date; onlySchools?: readonly string[] } = {},
): Promise<{ erased: number }> {
  const now = options.now ?? new Date();
  const today = todayInItaly(now);
  let erased = 0;
  const ids = (
    await db.execute<{ id: string }>(
      sql`select registro_schools_with_mad_due(${now.toISOString()}::timestamptz, ${today}::date) as id`,
    )
  ).rows
    .map((r) => r.id)
    .filter((id) => !options.onlySchools || options.onlySchools.includes(id));
  for (const schoolId of ids)
    await withTenant(db, schoolId as Id<'school'>, async (tx) => {
      const rows = await tx
        .select()
        .from(madApplications)
        .where(
          and(
            isNull(madApplications.erasedAt),
            or(
              and(isNull(madApplications.confirmedAt), lt(madApplications.confirmBy, now)),
              lt(madApplications.retainUntil, today),
            ),
          ),
        )
        .limit(500)
        .for('update', { skipLocked: true });
      for (const a of rows) {
        if (!madDueForErasure(a, now, today)) continue;
        await tx
          .update(madApplications)
          .set({
            familyName: '',
            givenName: '',
            taxCode: '',
            birthDate: null,
            email: '',
            phone: null,
            qualifications: '',
            experience: null,
            uploadKeyHash: '',
            confirmTokenHash: null,
            cvFilename: null,
            cvContentType: null,
            cvSizeBytes: null,
            cvSha256: null,
            cvStorageKey: null,
            erasedAt: now,
          })
          .where(eq(madApplications.id, a.id));
        await tx.insert(auditLog).values({
          id: newId('audit'),
          schoolId: schoolId as Id<'school'>,
          actorId: null,
          actorKind: 'system',
          action: 'mad.erase',
          targetId: a.id,
          details: { confirmed: a.confirmedAt !== null, retainUntil: a.retainUntil },
        });
        erased++;
      }
    });
  return { erased };
}

/** By SMTP with `NOTIFY_TRANSPORT=email`; in development one line per message, no address. */
export function madMailerOf(config: AppConfig): MadMailer {
  if (config.NOTIFY_TRANSPORT === 'email')
    return (message) =>
      sendMail(
        {
          host: config.SMTP_HOST as string,
          port: config.SMTP_PORT,
          secure: config.SMTP_SECURE,
          from: config.SMTP_FROM as string,
          ...(config.SMTP_USER
            ? { user: config.SMTP_USER, password: config.SMTP_PASSWORD ?? '' }
            : {}),
        },
        message,
      );
  return async (message) => {
    process.stdout.write(`${JSON.stringify({ msg: 'mad_mail', subject: message.subject })}\n`);
  };
}
