import { lessonPaperSignatures, type TenantTransaction } from '@registro/db';
import { type ActChannel, onPaper } from '@registro/domain';
import { and, eq, gte, isNull, lte } from 'drizzle-orm';
import { paperRegisterPolicyOf } from '../school-settings/criteria';

/** An hour «firmata sul foglio» (HYB-11), as the dashboards match signed hours. */
export interface PaperSignedHour {
  teacherId: string;
  classGroupId: string;
  subjectId: string;
  date: string;
  slot: number;
}

/**
 * The hours signed on the day's sheet in a range (standing records), for the dashboards that count
 * signed hours (office, statistics, the teacher's day): they count only where the school takes
 * paper for the signature, so with the register only the answer is empty. Also the school's
 * choice, for who must decide whether the register still asks.
 */
export async function paperSignedHours(
  tx: TenantTransaction,
  range: { from: string; to: string; teacherId?: string; classGroupId?: string },
): Promise<{ channel: ActChannel; hours: PaperSignedHour[] }> {
  const channel = (await paperRegisterPolicyOf(tx)).lessonSignature;
  if (!onPaper(channel)) return { channel, hours: [] };
  const hours = await tx
    .select({
      teacherId: lessonPaperSignatures.teacherId,
      classGroupId: lessonPaperSignatures.classGroupId,
      subjectId: lessonPaperSignatures.subjectId,
      date: lessonPaperSignatures.date,
      slot: lessonPaperSignatures.slot,
    })
    .from(lessonPaperSignatures)
    .where(
      and(
        gte(lessonPaperSignatures.date, range.from),
        lte(lessonPaperSignatures.date, range.to),
        isNull(lessonPaperSignatures.cancelledAt),
        range.teacherId ? eq(lessonPaperSignatures.teacherId, range.teacherId) : undefined,
        range.classGroupId ? eq(lessonPaperSignatures.classGroupId, range.classGroupId) : undefined,
      ),
    );
  return { channel, hours };
}
