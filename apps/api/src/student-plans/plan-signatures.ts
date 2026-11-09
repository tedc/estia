import type { PlanSignature, PlanSignatureStatus } from '@registro/contracts';
import {
  guardianships,
  studentPlanPaperSignatures,
  studentPlanSignatures,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  expectedPlanSigners,
  isAdult,
  type PlanSignatureChannelPolicy,
  planSignatureStatus,
  STUDENT_SIGNER_KEY,
  type StudentPlanKind,
} from '@registro/domain';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { todayInItaly } from '../common/access';
import { guardianMayAct } from '../common/guardians';
import { planSignatureChannels, planSignaturePolicyOf } from '../school-settings/criteria';

/**
 * PEI, PDP, PFI and PFP signed in the register or on paper (HYB-6): who is expected to sign (for a
 * student of age as the school chose, PLAN-5), the standing signatures in the register and the
 * standing paper records, signer by signer.
 */

/** The guardians of a student who may act for them today (court exclusions, students of age). */
export async function expectedGuardians(
  tx: TenantTransaction,
  studentId: string,
): Promise<string[]> {
  const today = todayInItaly();
  const rows = await tx
    .select({ userId: guardianships.userId })
    .from(guardianships)
    .where(eq(guardianships.studentId, studentId))
    .orderBy(asc(guardianships.createdAt));
  const out: string[] = [];
  for (const { userId } of rows)
    if (await guardianMayAct(tx, userId, studentId, 'record', today)) out.push(userId);
  return out;
}

/** The student's own account, if any, their name and birth date. */
export async function studentOf(tx: TenantTransaction, studentId: string) {
  const [row] = await tx
    .select({
      userId: students.userId,
      givenName: students.givenName,
      familyName: students.familyName,
      birthDate: students.birthDate,
    })
    .from(students)
    .where(eq(students.id, studentId));
  return row ?? null;
}

/** The standing signatures in the register of some versions, with who signed. */
export async function standingRegisterSignatures(
  tx: TenantTransaction,
  planIds: readonly string[],
) {
  if (planIds.length === 0) return [];
  return tx
    .select({ s: studentPlanSignatures, name: users.displayName })
    .from(studentPlanSignatures)
    .innerJoin(users, eq(users.id, studentPlanSignatures.userId))
    .where(
      and(
        inArray(studentPlanSignatures.planId, [...planIds]),
        isNull(studentPlanSignatures.cancelledAt),
      ),
    )
    .orderBy(asc(studentPlanSignatures.createdAt));
}

/** The standing «firmato su carta» of some versions, with who recorded them. */
export async function standingPaperSignatures(tx: TenantTransaction, planIds: readonly string[]) {
  if (planIds.length === 0) return [];
  const recorder = alias(users, 'recorder');
  return tx
    .select({ p: studentPlanPaperSignatures, recorderName: recorder.displayName })
    .from(studentPlanPaperSignatures)
    .innerJoin(recorder, eq(recorder.id, studentPlanPaperSignatures.recordedBy))
    .where(
      and(
        inArray(studentPlanPaperSignatures.planId, [...planIds]),
        isNull(studentPlanPaperSignatures.cancelledAt),
      ),
    )
    .orderBy(asc(studentPlanPaperSignatures.createdAt));
}

/** The signer key of a paper record: the guardian's user, or `student`. */
export const paperSignerKey = (p: { signerRole: string; signerUserId: string | null }) =>
  p.signerRole === 'self' ? STUDENT_SIGNER_KEY : (p.signerUserId ?? '');

export interface PlanSignatureView {
  signatures: PlanSignature[];
  signatureStatus: PlanSignatureStatus | null;
}

/**
 * The signatures of some versions of one student's plans: the standing ones in the register (the
 * list clients read before HYB-6) and, for an approved version, the status signer by signer under
 * the school's choice for its kind. A few queries for the whole list.
 */
export async function planSignatureViews(
  tx: TenantTransaction,
  studentId: string,
  plans: readonly { id: string; kind: StudentPlanKind; approved: boolean }[],
  policy?: PlanSignatureChannelPolicy,
): Promise<Map<string, PlanSignatureView>> {
  const views = new Map<string, PlanSignatureView>();
  if (plans.length === 0) return views;
  const ids = plans.map((p) => p.id);
  const register = await standingRegisterSignatures(tx, ids);
  const anyApproved = plans.some((p) => p.approved);
  const paper = anyApproved ? await standingPaperSignatures(tx, ids) : [];
  const choice = anyApproved ? (policy ?? (await planSignatureChannels(tx))) : null;
  const adultSigners = anyApproved ? await planSignaturePolicyOf(tx) : undefined;
  const guardians = anyApproved ? await expectedGuardians(tx, studentId) : [];
  const student = anyApproved ? await studentOf(tx, studentId) : null;
  const adult = student ? isAdult(student.birthDate, todayInItaly()) : false;
  // The student signs on their own behalf (`role` = `self`, PLAN-5), a guardian on theirs.
  const keyOf = (s: { userId: string; role: string }) =>
    s.role === 'self' ? STUDENT_SIGNER_KEY : s.userId;
  const named = new Map<string, string>(register.map(({ s, name }) => [s.userId, name]));
  const unnamed = [
    ...guardians,
    ...paper.flatMap(({ p }) => (p.signerUserId ? [p.signerUserId] : [])),
  ].filter((id) => !named.has(id));
  if (unnamed.length > 0)
    for (const u of await tx
      .select({ id: users.id, name: users.displayName })
      .from(users)
      .where(inArray(users.id, [...new Set(unnamed)])))
      named.set(u.id, u.name);
  const studentName = student ? `${student.givenName} ${student.familyName}` : null;
  for (const plan of plans) {
    const mine = register.filter(({ s }) => s.planId === plan.id);
    const signatures = mine.map(({ s, name }) => ({
      id: s.id,
      userId: s.userId,
      displayName: name,
      kind: s.kind,
      role: s.role === 'self' ? ('self' as const) : ('guardian' as const),
      signedAt: s.createdAt.toISOString(),
    }));
    if (!plan.approved || !choice) {
      views.set(plan.id, { signatures, signatureStatus: null });
      continue;
    }
    const channel = choice[plan.kind];
    const papers = paper.filter(({ p }) => p.planId === plan.id);
    const status = planSignatureStatus(
      expectedPlanSigners(plan.kind, guardians, adult, adultSigners),
      {
        register: mine.map(({ s }) => ({ key: keyOf(s), at: s.createdAt.toISOString() })),
        paper: papers.map(({ p }) => ({ key: paperSignerKey(p), at: p.signedOn })),
      },
      channel,
      choice.quorum,
    );
    views.set(plan.id, {
      signatures,
      signatureStatus: {
        channel,
        signed: status.signed,
        expectedCount: status.expectedCount,
        signedCount: status.signedCount,
        signers: status.signers.map((row) => {
          const inRegister = mine.find(({ s }) => keyOf(s) === row.key);
          const onPaper = papers.find(({ p }) => paperSignerKey(p) === row.key);
          return {
            key: row.key,
            role: row.role,
            displayName:
              row.key === STUDENT_SIGNER_KEY ? studentName : (named.get(row.key) ?? null),
            expected: row.expected,
            where: row.where,
            at: row.at,
            askInRegister: row.askInRegister,
            signOnPaper: row.signOnPaper,
            registerSignatureId: inRegister?.s.id ?? null,
            paper: onPaper
              ? {
                  id: onPaper.p.id,
                  kind: onPaper.p.kind,
                  signedOn: onPaper.p.signedOn,
                  recordedAt: onPaper.p.createdAt.toISOString(),
                  recordedBy: onPaper.p.recordedBy,
                  recordedByName: onPaper.recorderName,
                }
              : null,
          };
        }),
      },
    });
  }
  return views;
}
