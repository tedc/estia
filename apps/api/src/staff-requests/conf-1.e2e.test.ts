import { auditLog } from '@registro/db';
import { addDays, isoWeekday } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

// A Thursday at least a week ahead: ferie are not retroactive.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
let DAY = addDays(today, 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);

type Member = { userId: string; client: Client };

const DEFAULTS = {
  ata: 'dsga',
  teachers: 'principal',
  dsgaRoles: [
    'secretary',
    'admin_assistant_students',
    'admin_assistant_staff',
    'technical_assistant',
    'school_assistant',
  ],
  // PERS-1: by default only the vicario hears of the requests delegated to him.
  principalToldOfDelegated: false,
};

/** Who decides the requests of the personnel is the school's choice (CONF-1). */
describe.skipIf(!HAS_TEST_DATABASE)('personnel desk: the school chooses who decides', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Member;
  let vicario: Member;
  let dsga: Member;
  let caretaker: Member;
  let technician: Member;
  const holiday = (who: Member) =>
    created(who.client.post('/staff-requests', { kind: 'holiday', startsOn: DAY, endsOn: DAY }));
  const decide = (who: Member, id: string) =>
    who.client.post(`/staff-requests/${id}/decide`, { status: 'approved' });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    vicario = await addMember(s, 'vice_principal', 'Prof. Vicario');
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    caretaker = await addMember(s, 'school_assistant', 'Collaboratore Gallo');
    technician = await addMember(s, 'technical_assistant', 'Tecnico Villa');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts as before: the DSGA for the ATA, the principal for the teachers', async () => {
    expect((await s.teacher.client.get('/school/staff-decider-settings')).json()).toEqual(DEFAULTS);
  });

  it('is changed by the principal only, within the known choices, and audited', async () => {
    const change = { ...DEFAULTS, ata: 'principal' };
    expect(error(await s.secretary.post('/school/staff-decider-settings', change))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await dsga.client.post('/school/staff-decider-settings', change))).toEqual([
      403,
      'role_required',
    ]);
    // The delegation is the principal's own act: the vicario cannot grant it to himself.
    const collaborator = await addMember(s, 'ds_collaborator', 'Prof. Collaboratrice');
    for (const who of [vicario, collaborator])
      expect(
        error(
          await who.client.post('/school/staff-decider-settings', {
            ...DEFAULTS,
            teachers: 'deputy',
          }),
        ),
      ).toEqual([403, 'role_required']);
    expect(
      (
        await principal.client.post('/school/staff-decider-settings', {
          ...DEFAULTS,
          dsgaRoles: ['teacher'],
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await principal.client.post('/school/staff-decider-settings', { ...DEFAULTS, ata: 'vice' }))
        .statusCode,
    ).toBe(400);
    await created(principal.client.post('/school/staff-decider-settings', DEFAULTS));
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, s.schoolId),
          eq(auditLog.action, 'school.staff_decider_settings'),
        ),
      );
    expect(audit).toHaveLength(1);
    expect(audit[0]?.details).toEqual({ ...DEFAULTS, signInMethod: 'password' });
  });

  it('sends the ATA to the principal when the school chooses so', async () => {
    await created(
      principal.client.post('/school/staff-decider-settings', { ...DEFAULTS, ata: 'principal' }),
    );
    const id = await holiday(caretaker);
    expect((await dsga.client.get('/staff-requests/to-decide')).json()).toEqual([]);
    expect(error(await decide(dsga, id))).toEqual([403, 'not_your_decision']);
    expect((await principal.client.get('/staff-requests/to-decide')).json()).toMatchObject([
      { id, deciderRole: 'principal' },
    ]);
    expect((await decide(principal, id)).json()).toMatchObject({ status: 'approved' });
  });

  it('passes through the DSGA only the ATA roles the school lists', async () => {
    await created(
      principal.client.post('/school/staff-decider-settings', {
        ...DEFAULTS,
        dsgaRoles: ['school_assistant'],
      }),
    );
    const viaDsga = await holiday(caretaker);
    const viaPrincipal = await holiday(technician);
    const dsgaQueue = (await dsga.client.get('/staff-requests/to-decide')).json();
    expect(dsgaQueue.map((r: { id: string }) => r.id)).toEqual([viaDsga]);
    expect(error(await decide(dsga, viaPrincipal))).toEqual([403, 'not_your_decision']);
    await created(decide(dsga, viaDsga));
    await created(decide(principal, viaPrincipal));
  });

  it('lets the vicario decide the teachers on delegation, keeping the principal able to', async () => {
    const before = await holiday(s.teacher);
    // Without the delegation the vicario does not decide (PERS-5 keeps this).
    expect(error(await decide(vicario, before))).toEqual([403, 'not_your_decision']);
    await created(
      principal.client.post('/school/staff-decider-settings', { ...DEFAULTS, teachers: 'deputy' }),
    );
    // A request keeps the decider it had when submitted.
    expect(error(await decide(vicario, before))).toEqual([403, 'not_your_decision']);
    const delegated = await holiday(s.otherTeacher);
    expect((await vicario.client.get('/staff-requests/to-decide')).json()).toMatchObject([
      { id: delegated, deciderRole: 'vice_principal' },
    ]);
    expect((await decide(vicario, delegated)).json()).toMatchObject({ status: 'approved' });
    // The vicario's own requests go to the principal; the principal still decides delegated ones.
    const own = await holiday(vicario);
    expect(error(await decide(vicario, own))).toEqual([403, 'not_your_decision']);
    const another = await created(
      s.teacher.client.post('/staff-requests', {
        kind: 'personal_permit',
        startsOn: DAY,
        endsOn: DAY,
        reason: 'Motivi familiari',
      }),
    );
    const queue = (await principal.client.get('/staff-requests/to-decide')).json();
    expect(queue.map((r: { id: string }) => r.id)).toEqual(
      expect.arrayContaining([before, own, another]),
    );
    await created(decide(principal, another));
    await created(principal.client.post('/school/staff-decider-settings', DEFAULTS));
  });
});
