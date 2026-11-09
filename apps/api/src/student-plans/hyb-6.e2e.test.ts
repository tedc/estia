import { auditLog } from '@registro/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

type Member = Awaited<ReturnType<typeof addMember>>;

interface Signer {
  key: string;
  role: string;
  displayName: string | null;
  expected: boolean;
  where: string | null;
  at: string | null;
  registerSignatureId: string | null;
  paper: { id: string; signedOn: string } | null;
}

/**
 * PEI, PDP, PFI and PFP signed on paper (HYB-6): the office records the signed sheet of a guardian,
 * cancels it with a reason, and the plan reads «firmato»; the school chooses the forms.
 */
describe.skipIf(!HAS_TEST_DATABASE)('plans signed in the register or on paper (HYB-6)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Member;
  let dsga: Member;
  let father: Member;
  let planId: string;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  const statusOf = async () =>
    (await s.secretary.get(`/student-plans/${planId}`)).json().signatureStatus as {
      channel: string;
      signed: boolean;
      expectedCount: number;
      signedCount: number;
      signers: Signer[];
    };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    father = await addMember(s, 'guardian', 'Papà Verdi');
    await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    planId = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { quadro_informativo: { text: 'Quadro di prova' } },
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with both forms and one signature, changed by the presidenza only', async () => {
    const settings = (await s.secretary.get('/school/plan-signature-channel-settings')).json();
    expect(settings).toEqual({ pei: 'both', pdp: 'both', pfi: 'both', pfp: 'both', quorum: 'any' });
    const choice = { pei: 'both', pdp: 'paper', pfi: 'register', pfp: 'both', quorum: 'all' };
    expect(
      error(await s.teacher.client.post('/school/plan-signature-channel-settings', choice))[0],
    ).toBe(403);
    await created(principal.client.post('/school/plan-signature-channel-settings', choice));
    expect((await s.secretary.get('/school/plan-signature-channel-settings')).json()).toEqual(
      choice,
    );
  });

  it('refuses a paper signature before the approval, then records it with the sheet date', async () => {
    const paper = { signerRole: 'guardian', signerUserId: father.userId, signedOn: today };
    expect(
      error(await s.secretary.post(`/student-plans/${planId}/paper-signatures`, paper)),
    ).toEqual([422, 'plan_not_approved']);
    await created(
      s.secretary.post(`/student-plans/${planId}/approve`, { stage: 'initial', decidedOn: today }),
    );
    expect(
      error(
        await s.secretary.post(`/student-plans/${planId}/paper-signatures`, {
          ...paper,
          signedOn: '2099-01-01',
        }),
      ),
    ).toEqual([422, 'signed_in_future']);
    expect(
      error(
        await s.secretary.post(`/student-plans/${planId}/paper-signatures`, {
          ...paper,
          signerUserId: s.teacher.userId,
        }),
      ),
    ).toEqual([422, 'not_a_signer']);
    expect(
      error(
        await s.secretary.post(`/student-plans/${planId}/paper-signatures`, {
          signerRole: 'guardian',
          signedOn: today,
        }),
      )[0],
    ).toBe(400);
    const id = await created(s.secretary.post(`/student-plans/${planId}/paper-signatures`, paper));
    expect(
      error(await s.secretary.post(`/student-plans/${planId}/paper-signatures`, paper)),
    ).toEqual([422, 'already_marked']);
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'student_plan.paper_sign'));
    expect(audit.map((a) => a.targetId)).toContain(planId);
    // Signed on paper, the father is not asked again in the register.
    expect(
      error(await father.client.post(`/student-plans/${planId}/sign`, { kind: 'signed' })),
    ).toEqual([422, 'plan_already_signed']);
    const status = await statusOf();
    expect(status.channel).toBe('both');
    const row = status.signers.find((x) => x.key === father.userId);
    expect(row).toMatchObject({ where: 'paper', at: today, displayName: 'Papà Verdi' });
    expect(row?.paper?.id).toBe(id);
  });

  it('reads «firmato» when every guardian has signed, in the register or on paper', async () => {
    expect((await statusOf()).signed).toBe(false);
    await created(s.parent.client.post(`/student-plans/${planId}/sign`, { kind: 'signed' }));
    const status = await statusOf();
    expect(status).toMatchObject({ signed: true, expectedCount: 2, signedCount: 2 });
    expect(status.signers.find((x) => x.key === s.parent.userId)?.where).toBe('register');
    // The family reads the same status.
    const seen = (await s.parent.client.get(`/students/${s.studentId}/plans`)).json();
    expect(seen.find((v: { id: string }) => v.id === planId)?.signatureStatus.signed).toBe(true);
  });

  it('cancels a paper signature with a reason, never deleting it', async () => {
    const row = (await statusOf()).signers.find((x) => x.key === father.userId);
    const reason = { reason: 'Foglio di un’altra versione' };
    expect(
      error(
        await s.teacher.client.post(
          `/student-plan-paper-signatures/${row?.paper?.id}/cancel`,
          reason,
        ),
      )[0],
    ).toBe(403);
    await created(
      s.secretary.post(`/student-plan-paper-signatures/${row?.paper?.id}/cancel`, reason),
    );
    expect(
      error(
        await s.secretary.post(`/student-plan-paper-signatures/${row?.paper?.id}/cancel`, reason),
      ),
    ).toEqual([422, 'already_cancelled']);
    const status = await statusOf();
    expect(status.signed).toBe(false);
    expect(status.signers.find((x) => x.key === father.userId)?.where).toBeNull();
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'student_plan.paper_sign_cancel'));
    expect(audit).toHaveLength(1);
  });

  it('cancels a register signature given by mistake, then the guardian signs again', async () => {
    const row = (await statusOf()).signers.find((x) => x.key === s.parent.userId);
    expect(row?.registerSignatureId).toBeTruthy();
    await created(
      s.secretary.post(`/student-plan-signatures/${row?.registerSignatureId}/cancel`, {
        reason: 'Firma per errore',
      }),
    );
    expect((await statusOf()).signers.find((x) => x.key === s.parent.userId)?.where).toBeNull();
    await created(s.parent.client.post(`/student-plans/${planId}/sign`, { kind: 'acknowledged' }));
    const plan = (await s.parent.client.get(`/student-plans/${planId}`)).json();
    expect(plan.signatures).toEqual([expect.objectContaining({ kind: 'acknowledged' })]);
  });

  it('keeps the register closed where the school takes only paper, and paper where only the register', async () => {
    const pdp = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pdp',
        schoolYearId: s.yearId,
        sections: {},
      }),
    );
    // The class council approves a PDP: the presidenza chairs it.
    await created(
      principal.client.post(`/student-plans/${pdp}/approve`, {
        stage: 'initial',
        decidedOn: today,
      }),
    );
    expect(
      error(await s.parent.client.post(`/student-plans/${pdp}/sign`, { kind: 'signed' })),
    ).toEqual([422, 'register_not_used']);
    await created(
      principal.client.post('/school/plan-signature-channel-settings', {
        pei: 'register',
        pdp: 'paper',
        pfi: 'register',
        pfp: 'both',
        quorum: 'all',
      }),
    );
    expect(
      error(
        await s.secretary.post(`/student-plans/${planId}/paper-signatures`, {
          signerRole: 'guardian',
          signerUserId: father.userId,
          signedOn: today,
        }),
      ),
    ).toEqual([422, 'paper_not_used']);
  });

  it('keeps paper signatures from who does not keep special-category data', async () => {
    expect(
      error(
        await dsga.client.post(`/student-plans/${planId}/paper-signatures`, {
          signerRole: 'guardian',
          signerUserId: father.userId,
          signedOn: today,
        }),
      ),
    ).toEqual([403, 'special_data_denied']);
    expect(
      error(
        await s.teacher.client.post(`/student-plans/${planId}/paper-signatures`, {
          signerRole: 'guardian',
          signerUserId: father.userId,
          signedOn: today,
        }),
      ),
    ).toEqual([403, 'role_required']);
  });
});
