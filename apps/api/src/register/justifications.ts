import type { JustificationSummary, PaperJustification } from '@registro/contracts';
import { guardianships, justifications, students, type TenantTransaction } from '@registro/db';
import {
  checkJustification,
  isAdult,
  type JustificationAttempt,
  type JustificationRefusal,
  justificationChannelOf,
} from '@registro/domain';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import { forbidden, unprocessable } from '../common/api-errors';
import { guardianMayAct } from '../common/guardians';
import { justificationChannelOf as schoolJustificationChannel } from '../school-settings/criteria';

/**
 * Justifications between the booklet and the register (HYB-4): the school's choice decides who
 * justifies where; a paper one says on what it was written, who signed it and the date on it.
 */

const REFUSALS: Record<JustificationRefusal, string> = {
  paper_justification_disabled:
    'La scuola raccoglie le giustificazioni solo nel registro: le scrive la famiglia dal suo accesso.',
  register_justification_disabled:
    'La scuola raccoglie le giustificazioni sul libretto: firmalo e consegnalo a scuola.',
  signer_not_guardian: 'Chi ha firmato non è un genitore che può giustificare per questo studente.',
  signer_not_adult: 'Lo studente firma da solo le giustificazioni solo se è maggiorenne.',
  signed_on_in_future: 'La data scritta sulla giustificazione non può essere dopo oggi.',
};

/** The columns a justification gets from who wrote it and from the paper, if any. */
export interface JustificationSource {
  channel: 'register' | 'paper';
  paperDocument: string | null;
  signedByGuardianId: string | null;
  signedByStudent: boolean;
  signedOn: string | null;
}

/**
 * Checks a justification against the school's choice and, on paper, the signer; answers the
 * columns to write. `by` is who is writing: the family in the register or the staff from paper.
 */
export async function justificationSource(
  tx: TenantTransaction,
  by: 'family' | 'staff',
  event: { studentId: string; date: string },
  paper: PaperJustification | undefined,
): Promise<JustificationSource> {
  if (by === 'family' && paper)
    throw forbidden(
      'paper_justification_staff_only',
      'La giustificazione dal libretto la registra un docente della classe o la segreteria.',
    );
  const today = todayInItaly();
  let attempt: JustificationAttempt = { by: 'family' };
  if (by === 'staff') {
    attempt = { by: 'staff', ...(paper ? { signedOn: paper.signedOn } : {}) };
    if (paper?.signedBy.kind === 'guardian') {
      const [g] = await tx
        .select({ userId: guardianships.userId })
        .from(guardianships)
        .where(
          and(
            eq(guardianships.id, paper.signedBy.guardianshipId),
            eq(guardianships.studentId, event.studentId),
          ),
        );
      attempt.signer = {
        kind: 'guardian',
        guardianMayJustify: g
          ? await guardianMayAct(tx, g.userId, event.studentId, 'justify', today)
          : false,
      };
    } else if (paper?.signedBy.kind === 'student') {
      const [s] = await tx
        .select({ birthDate: students.birthDate })
        .from(students)
        .where(eq(students.id, event.studentId));
      attempt.signer = { kind: 'student', studentAdult: !!s && isAdult(s.birthDate, event.date) };
    }
  }
  const check = checkJustification(await schoolJustificationChannel(tx), attempt, today);
  if (!check.ok) throw unprocessable(check.reason, REFUSALS[check.reason]);
  if (by === 'family')
    return {
      channel: 'register',
      paperDocument: null,
      signedByGuardianId: null,
      signedByStudent: false,
      signedOn: null,
    };
  return {
    channel: 'paper',
    paperDocument: paper?.document ?? null,
    signedByGuardianId: paper?.signedBy.kind === 'guardian' ? paper.signedBy.guardianshipId : null,
    signedByStudent: paper?.signedBy.kind === 'student',
    signedOn: paper?.signedOn ?? null,
  };
}

type JustificationRow = typeof justifications.$inferSelect;

export function toJustificationSummary(row: JustificationRow): JustificationSummary {
  const signedBy = row.signedByGuardianId
    ? { kind: 'guardian', guardianshipId: row.signedByGuardianId }
    : row.signedByStudent
      ? { kind: 'student', guardianshipId: null }
      : null;
  return {
    id: row.id,
    channel: justificationChannelOf(row.channel),
    paperDocument: row.paperDocument,
    signedBy,
    signedOn: row.signedOn,
    justifiedBy: row.justifiedBy,
    justifiedAt: row.createdAt.toISOString(),
    accepted: row.acceptedAt !== null,
  };
}

/** The standing justification of each event of a list, in one query. */
export async function standingJustifications(
  tx: TenantTransaction,
  eventIds: readonly string[],
): Promise<Map<string, JustificationSummary>> {
  if (eventIds.length === 0) return new Map();
  const rows = await tx
    .select()
    .from(justifications)
    .where(
      and(
        inArray(justifications.attendanceEventId, [...new Set(eventIds)]),
        isNull(justifications.cancelledAt),
      ),
    );
  return new Map(rows.map((r) => [r.attendanceEventId, toJustificationSummary(r)]));
}
