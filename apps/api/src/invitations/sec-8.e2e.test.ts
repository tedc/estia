import { notificationOutbox } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  as,
  HAS_TEST_DATABASE,
  type Harness,
  passwordSession,
  startHarness,
} from '../../test/harness';
import { choosePassword, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// SEC-8 (audit of 20/11, M7): no identity oracle across schools. School B adding the email of a
// person of school A gets the same answer as for a new email, never `tax_code_mismatch`; the
// person is not in school B until they accept after signing in (or decline); school B lists the
// name it wrote, not the one school A chose.
const PASSWORD = 'una-password-lunga-abbastanza';

describe.skipIf(!HAS_TEST_DATABASE)('no identity oracle across schools (SEC-8)', () => {
  let h: Harness;
  let a: SchoolFixture;
  let b: SchoolFixture;
  const known = `${newId('user')}@example.test`;
  const other = `${newId('user')}@example.test`;
  let knownId: string;
  let otherId: string;

  beforeAll(async () => {
    h = await startHarness();
    a = await setUpSchool(h);
    b = await setUpSchool(h);
    for (const [email, name, taxCode] of [
      [known, 'Mario Rossi, nome della scuola A', 'BNCNNA10H52H501X'],
      [other, 'Anna Neri, nome della scuola A', undefined],
    ] as const) {
      const response = await a.secretary.post('/members', {
        email,
        displayName: name,
        role: 'teacher',
        ...(taxCode ? { taxCode } : {}),
      });
      expect(response.statusCode).toBe(201);
      // The password the person chose from school A's invitation (SEC-2).
      await choosePassword(h, response.json().userId, PASSWORD);
    }
  });

  afterAll(async () => {
    await h?.close();
  });

  it('answers the same whether the email exists or not', async () => {
    const existing = await b.secretary.post('/members', {
      email: known,
      displayName: 'Prof. Rossi',
      role: 'teacher',
      // Another tax code than school A wrote: no `tax_code_mismatch` any more.
      taxCode: 'SPSMRC10B03F839Y',
    });
    const fresh = await b.secretary.post('/members', {
      email: `${newId('user')}@example.test`,
      displayName: 'Prof. Nuovo',
      role: 'teacher',
      // The tax code of school A's account: no refusal that would confirm it exists.
      taxCode: 'BNCNNA10H52H501X',
    });
    expect([existing.statusCode, fresh.statusCode]).toEqual([201, 201]);
    expect(Object.keys(existing.json()).sort()).toEqual(Object.keys(fresh.json()).sort());
    expect(existing.json().invited).toBe(fresh.json().invited);
    knownId = existing.json().userId;
    // School B lists the name it wrote.
    const members = (await b.secretary.get('/members')).json() as {
      userId: string;
      displayName: string;
    }[];
    expect(members.find((m) => m.userId === knownId)?.displayName).toBe('Prof. Rossi');
    expect(JSON.stringify(members)).not.toContain('nome della scuola A');
    // School A's account is untouched: its password still opens it.
    await passwordSession(h, known, PASSWORD);
  });

  it('keeps the person out of school B until they accept', async () => {
    const cookie = await passwordSession(h, known, PASSWORD);
    const inB = as(h, cookie, b.schoolId);
    expect(error(await inB.get('/me/school'))).toEqual([403, 'not_a_member']);
    const me = (await inB.get('/me')).json() as { schools: { schoolId: string }[] };
    expect(me.schools.map((s) => s.schoolId)).toEqual([a.schoolId]);
    const invitations = (await inB.get('/me/invitations')).json();
    expect(invitations).toMatchObject([{ schoolId: b.schoolId, role: 'teacher' }]);

    // Nobody else answers it.
    const stranger = as(h, await passwordSession(h, other, PASSWORD), b.schoolId);
    expect(
      error(await stranger.post(`/me/invitations/${invitations[0].membershipId}/accept`)),
    ).toEqual([404, 'invitation_not_found']);

    await created(inB.post(`/me/invitations/${invitations[0].membershipId}/accept`));
    expect((await inB.get('/me/school')).json()).toMatchObject({ effectiveRoles: ['teacher'] });
    expect((await inB.get('/me/invitations')).json()).toEqual([]);
    expect(error(await inB.post(`/me/invitations/${invitations[0].membershipId}/accept`))).toEqual([
      404,
      'invitation_not_found',
    ]);
    // Once in the school, a second role is in force at once.
    await created(
      b.secretary.post('/members', {
        email: known,
        displayName: 'Prof. Rossi',
        role: 'class_coordinator',
      }),
    );
    expect(((await inB.get('/me/school')).json().effectiveRoles as string[]).sort()).toEqual([
      'class_coordinator',
      'teacher',
    ]);
  });

  it('lets the person decline: the role never comes into force', async () => {
    const added = await b.secretary.post('/members', {
      email: other,
      displayName: 'Prof.ssa Neri',
      role: 'teacher',
    });
    expect(added.statusCode).toBe(201);
    otherId = added.json().userId;
    const inB = as(h, await passwordSession(h, other, PASSWORD), b.schoolId);
    const [invitation] = (await inB.get('/me/invitations')).json();
    await created(inB.post(`/me/invitations/${invitation.membershipId}/decline`));
    expect((await inB.get('/me/invitations')).json()).toEqual([]);
    expect(error(await inB.get('/me/school'))).toEqual([403, 'not_a_member']);
    // The row stays in school B, with the name school B wrote.
    const members = (await b.secretary.get('/members')).json() as {
      userId: string;
      displayName: string;
    }[];
    expect(members.find((m) => m.userId === otherId)?.displayName).toBe('Prof.ssa Neri');
  });

  it('invites an existing account linked as a student too', async () => {
    const student = await created(
      b.secretary.post('/students', {
        givenName: 'Giulio',
        familyName: 'Bassi',
        birthDate: '2009-02-11',
      }),
    );
    const email = `${newId('user')}@example.test`;
    await created(
      a.secretary.post('/members', { email, displayName: 'Giulio, scuola A', role: 'guardian' }),
    );
    const linked = await b.secretary.post(`/students/${student}/account`, { email });
    expect(linked.statusCode).toBe(201);
    const userId = linked.json().userId;
    const members = (await b.secretary.get('/members')).json() as {
      userId: string;
      displayName: string;
    }[];
    expect(members.find((m) => m.userId === userId)?.displayName).toBe('Giulio Bassi');
  });

  it('sends nothing of school B to a person who has not accepted it', async () => {
    const waiting = `${newId('user')}@example.test`;
    await created(
      a.secretary.post('/members', { email: waiting, displayName: 'In A', role: 'guardian' }),
    );
    const pending = await b.secretary.post('/members', {
      email: waiting,
      displayName: 'Genitore invitato',
      role: 'guardian',
    });
    const fresh = await b.secretary.post('/members', {
      email: `${newId('user')}@example.test`,
      displayName: 'Genitore nuovo',
      role: 'guardian',
    });
    const pendingId = pending.json().userId as string;
    const freshId = fresh.json().userId as string;
    // The same answer for both: no count tells that one of them existed.
    const sent = await b.secretary.post('/communications', {
      title: 'Avviso',
      body: 'Testo',
      audience: { scope: 'people', userIds: [pendingId, freshId] },
    });
    expect(sent.statusCode).toBe(201);
    expect(sent.json().recipientCount).toBe(2);
    const queued = (userId: string) =>
      h.owner.db
        .select()
        .from(notificationOutbox)
        .where(
          and(eq(notificationOutbox.userId, userId), eq(notificationOutbox.schoolId, b.schoolId)),
        );
    // Only the notice that school B added the account (SEC-2): nothing of what school B sends.
    expect((await queued(pendingId)).map((r) => r.kind)).toEqual(['account_notice']);
    expect((await queued(freshId)).length).toBeGreaterThan(0);
  });
});
