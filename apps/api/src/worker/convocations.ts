import {
  type Database,
  hiringConvocations,
  hiringPosts,
  hiringRankingEntries,
  schools,
  withTenant,
} from '@registro/db';
import type { Id } from '@registro/domain';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { clockInItaly, todayInItaly } from '../common/access';
import { MAX_ATTEMPTS } from './deliver';
import type { MailMessage } from './smtp';

/** One e-mail to an aspirant: they have no account, so the address comes from the ranking. */
export type ConvocationMailer = (message: MailMessage) => Promise<void>;

const EMPLOYMENT: Record<string, string> = {
  short_term: 'supplenza breve e saltuaria',
  fixed_term_june: 'supplenza fino al termine delle attività didattiche (30 giugno)',
  fixed_term_august: 'supplenza annuale (31 agosto)',
  permanent: 'contratto a tempo indeterminato',
  other: 'supplenza',
};

const italianDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * The text of a convocation: the school, the ranking and place, the post (hours, dates, kind),
 * the deadline, and what the school says about answering. Never why the post is open: the reason
 * can name the absent person and their health.
 */
export function convocationMail(c: {
  schoolName: string;
  displayName: string;
  ranking: string;
  band: number;
  position: number;
  weeklyMinutes: number;
  startsOn: string;
  endsOn: string;
  employmentKind: string;
  respondBy: Date;
  contactNote: string;
}): Omit<MailMessage, 'to'> {
  const hours = c.weeklyMinutes / 60;
  return {
    subject: `Convocazione per una supplenza: ${c.schoolName}`,
    text: [
      `Gentile ${c.displayName},`,
      '',
      `la scuola ${c.schoolName} la convoca dalla graduatoria d’istituto ${c.ranking} (fascia ${c.band}, posizione ${c.position}) per questo posto:`,
      '',
      `- ${EMPLOYMENT[c.employmentKind] ?? 'supplenza'}`,
      `- ${Number.isInteger(hours) ? hours : hours.toFixed(1).replace('.', ',')} ore settimanali`,
      `- dal ${italianDate(c.startsOn)} al ${italianDate(c.endsOn)}`,
      '',
      `Risponda entro le ${clockInItaly(c.respondBy)} del ${italianDate(todayInItaly(c.respondBy))}, accettando o rinunciando.`,
      ...(c.contactNote ? ['', c.contactNote] : []),
      '',
      'Se non aspettava questo messaggio, lo segnali alla scuola.',
    ].join('\n'),
  };
}

/**
 * Sends the e-mails of the convocations waiting, school by school inside `withTenant()`, rows
 * taken with `FOR UPDATE SKIP LOCKED` (never twice). A withdrawn convocation is not sent. After
 * MAX_ATTEMPTS a failed one is `failed`, and the office sees it on the post.
 */
export async function deliverConvocations(
  db: Database,
  send: ConvocationMailer,
  options: { batch?: number; onlySchools?: readonly string[] } = {},
): Promise<{ sent: number; failed: number; retried: number }> {
  const report = { sent: 0, failed: 0, retried: 0 };
  const ids = (
    await db.execute<{ id: string }>(sql`select registro_schools_with_pending_convocations() as id`)
  ).rows
    .map((r) => r.id)
    .filter((id) => !options.onlySchools || options.onlySchools.includes(id));
  for (const schoolId of ids)
    await withTenant(db, schoolId as Id<'school'>, async (tx) => {
      const [school] = await tx
        .select({ name: schools.name, contactNote: schools.hiringContactNote })
        .from(schools);
      const rows = await tx
        .select({ c: hiringConvocations, e: hiringRankingEntries, p: hiringPosts })
        .from(hiringConvocations)
        .innerJoin(hiringRankingEntries, eq(hiringRankingEntries.id, hiringConvocations.entryId))
        .innerJoin(hiringPosts, eq(hiringPosts.id, hiringConvocations.postId))
        .where(
          and(eq(hiringConvocations.mailStatus, 'pending'), isNull(hiringConvocations.cancelledAt)),
        )
        .orderBy(asc(hiringConvocations.createdAt))
        .limit(options.batch ?? 100)
        .for('update', { of: hiringConvocations, skipLocked: true });
      for (const { c, e, p } of rows) {
        try {
          await send({
            to: e.email,
            ...convocationMail({
              schoolName: school?.name ?? 'della scuola',
              displayName: `${e.givenName} ${e.familyName}`,
              ranking: e.ranking,
              band: e.band,
              position: e.position,
              weeklyMinutes: p.weeklyMinutes,
              startsOn: p.startsOn,
              endsOn: p.endsOn,
              employmentKind: p.employmentKind,
              respondBy: c.respondBy,
              contactNote: school?.contactNote ?? '',
            }),
          });
          await tx
            .update(hiringConvocations)
            .set({ mailStatus: 'sent', mailSentAt: new Date(), mailAttempts: c.mailAttempts + 1 })
            .where(eq(hiringConvocations.id, c.id));
          report.sent++;
        } catch {
          const attempts = c.mailAttempts + 1;
          const failed = attempts >= MAX_ATTEMPTS;
          await tx
            .update(hiringConvocations)
            .set({ mailStatus: failed ? 'failed' : 'pending', mailAttempts: attempts })
            .where(eq(hiringConvocations.id, c.id));
          if (failed) report.failed++;
          else report.retried++;
        }
      }
    });
  return report;
}
