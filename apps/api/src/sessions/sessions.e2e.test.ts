import { auditLog, authSessions, authVerifications, memberships, schools } from '@registro/db';
import { addDays, newId } from '@registro/domain';
import { makeSignature } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, HAS_TEST_DATABASE, type Harness, startHarness, WEB_ORIGIN } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';
import { todayInItaly } from '../common/access';

const AUTH_SECRET = 'test-secret-test-secret-test-secret-123';

/** Sessions (SEC-5) and the name a person shows (SEC-6), end to end. */
describe.skipIf(!HAS_TEST_DATABASE)('sessions and names', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  /** A session written directly, with the times the test needs. */
  async function sessionOf(
    userId: string,
    times: { createdAt?: Date; updatedAt?: Date } = {},
  ): Promise<{ id: string; cookie: string }> {
    const id = newId('authSession');
    const token = `${id}-token`;
    await h.auth.db.insert(authSessions).values({
      id,
      userId,
      token,
      expiresAt: new Date(Date.now() + 3600_000),
      signInMethod: 'password',
      // As if the code of the app was typed: the presidenza needs it (SEC-4), like passwordSession.
      secondFactor: 'totp',
      ...times,
    });
    return {
      id,
      cookie: `better-auth.session_token=${token}.${await makeSignature(token, AUTH_SECRET)}`,
    };
  }

  const exists = async (id: string) =>
    (await h.auth.db.select().from(authSessions).where(eq(authSessions.id, id))).length > 0;

  describe('Better Auth, only what the register uses (SEC-6)', () => {
    it('answers 404 on update-user, list-sessions and the rest', async () => {
      for (const [method, url] of [
        ['POST', '/api/auth/update-user'],
        ['GET', '/api/auth/list-sessions'],
        ['POST', '/api/auth/change-email'],
        ['POST', '/api/auth/delete-user'],
        ['POST', '/api/auth/revoke-sessions'],
      ] as const) {
        const response = await h.app.inject({
          method,
          url,
          headers: {
            cookie: (await sessionOf(s.teacher.userId)).cookie,
            origin: WEB_ORIGIN,
            'content-type': 'application/json',
          },
          ...(method === 'POST' ? { payload: { name: 'Il Dirigente' } } : {}),
        });
        expect([url, response.statusCode]).toEqual([url, 404]);
      }
    });

    it('keeps the old name after update-user was refused', async () => {
      const me = (await s.teacher.client.get('/me')).json();
      expect(me.user.displayName).toBe('Prof. Rossi');
    });
  });

  describe('the name, changed by the office only (SEC-6)', () => {
    let conversationId: string;

    beforeAll(async () => {
      await created(
        principal.client.post('/school/messaging-settings', {
          weekdays: [1, 2, 3, 4, 5, 6, 7],
          from: '00:00',
          to: '23:59',
        }),
      );
      conversationId = await created(
        s.parent.client.post('/conversations', {
          studentId: s.studentId,
          staffId: s.teacher.userId,
          subject: 'Nomi',
          body: 'Buongiorno.',
        }),
      );
      await created(
        s.teacher.client.post(`/conversations/${conversationId}/messages`, { body: 'Salve.' }),
      );
    });

    it('is refused to the teacher, done by the secretary with a row in audit_log', async () => {
      const body = { displayName: 'Prof.ssa Rossi Neri', reason: 'Cognome aggiunto' };
      expect(
        error(await s.teacher.client.post(`/members/${s.teacher.userId}/display-name`, body)),
      ).toEqual([403, 'role_required']);
      expect(
        (await s.secretary.post(`/members/${s.teacher.userId}/display-name`, body)).statusCode,
      ).toBe(201);
      const [row] = await h.owner.db
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, 'member.display_name_change'),
            eq(auditLog.targetId, s.teacher.userId),
          ),
        );
      expect(row?.details).toMatchObject({
        previous: 'Prof. Rossi',
        displayName: 'Prof.ssa Rossi Neri',
      });
    });

    it('leaves the messages already sent with the name they were sent with', async () => {
      const conversation = (await s.parent.client.get(`/conversations/${conversationId}`)).json();
      expect(conversation.messages[1].authorName).toBe('Prof. Rossi');
      await created(
        s.teacher.client.post(`/conversations/${conversationId}/messages`, { body: 'Ancora io.' }),
      );
      const after = (await s.parent.client.get(`/conversations/${conversationId}`)).json();
      expect(after.messages[2].authorName).toBe('Prof.ssa Rossi Neri');
    });

    it('is not changed for someone of another school', async () => {
      expect(
        error(
          await s.secretary.post(`/members/${newId('user')}/display-name`, {
            displayName: 'Nessuno',
            reason: 'Prova',
          }),
        ),
      ).toEqual([404, 'member_not_found']);
    });
  });

  describe('the life of a session (SEC-5)', () => {
    it('lasts a fixed time from the sign-in and does not stretch with use', async () => {
      const member = await addMember(s, 'teacher', 'Prof. Durata');
      const [row] = await h.auth.db
        .select()
        .from(authSessions)
        .where(eq(authSessions.userId, member.userId));
      const hours = ((row?.expiresAt.getTime() ?? 0) - (row?.createdAt.getTime() ?? 0)) / 3600_000;
      expect(Math.round(hours)).toBe(12);
      await member.client.get('/me/school');
      const [again] = await h.auth.db
        .select()
        .from(authSessions)
        .where(eq(authSessions.id, row?.id ?? ''));
      expect(again?.expiresAt.getTime()).toBe(row?.expiresAt.getTime());
    });

    it('is closed by the school’s inactivity, and kept while in use', async () => {
      const idle = await sessionOf(s.teacher.userId, {
        updatedAt: new Date(Date.now() - 61 * 60_000),
      });
      const response = await as(h, idle.cookie, s.schoolId).get('/me/school');
      expect(error(response)).toEqual([401, 'session_expired']);
      expect(await exists(idle.id)).toBe(false);

      const used = await sessionOf(s.teacher.userId, {
        updatedAt: new Date(Date.now() - 30 * 60_000),
      });
      expect((await as(h, used.cookie, s.schoolId).get('/me/school')).statusCode).toBe(200);
      const [row] = await h.auth.db.select().from(authSessions).where(eq(authSessions.id, used.id));
      expect(Date.now() - (row?.updatedAt.getTime() ?? 0)).toBeLessThan(60_000);
    });

    it('follows the inactivity the school chose', async () => {
      await created(
        principal.client.post('/school/session-settings', {
          idleMinutes: 120,
          freshMinutes: 15,
          lockoutThreshold: 5,
          lockoutSeconds: 60,
          lockoutNoticeRoles: ['secretary', 'dsga'],
        }),
      );
      expect((await s.teacher.client.get('/school/session-settings')).json()).toMatchObject({
        idleMinutes: 120,
      });
      const idle = await sessionOf(s.teacher.userId, {
        updatedAt: new Date(Date.now() - 61 * 60_000),
      });
      expect((await as(h, idle.cookie, s.schoolId).get('/me/school')).statusCode).toBe(200);
      expect(
        error(
          await s.teacher.client.post('/school/session-settings', {
            idleMinutes: 600,
            freshMinutes: 15,
            lockoutThreshold: 5,
            lockoutSeconds: 60,
            lockoutNoticeRoles: [],
          }),
        ),
      ).toEqual([403, 'role_required']);
    });

    it('wants a recent sign-in for the school’s sign-in methods', async () => {
      const old = await sessionOf(principal.userId, {
        createdAt: new Date(Date.now() - 30 * 60_000),
      });
      const response = await as(h, old.cookie, s.schoolId).post('/school/sign-in-settings', {
        passwordDisabledFor: [],
      });
      expect(error(response)).toEqual([403, 'recent_sign_in_required']);
      expect(
        (await principal.client.post('/school/sign-in-settings', { passwordDisabledFor: [] }))
          .statusCode,
      ).toBe(201);
    });

    it('wants a recent sign-in to change the session settings themselves', async () => {
      // Otherwise an old session widens freshMinutes first and then does what it wants.
      const old = await sessionOf(principal.userId, {
        createdAt: new Date(Date.now() - 30 * 60_000),
      });
      const wider = {
        idleMinutes: 720,
        freshMinutes: 240,
        lockoutThreshold: 50,
        lockoutSeconds: 10,
        lockoutNoticeRoles: [],
      };
      expect(
        error(await as(h, old.cookie, s.schoolId).post('/school/session-settings', wider)),
      ).toEqual([403, 'recent_sign_in_required']);
      expect((await principal.client.get('/school/session-settings')).json()).toMatchObject({
        freshMinutes: 15,
      });
    });

    it('closes every session when the password is chosen again', async () => {
      const member = await addMember(s, 'teacher', 'Prof. Reset');
      const other = await sessionOf(member.userId);
      const token = `reset-${newId('authVerification')}`;
      await h.auth.db.insert(authVerifications).values({
        id: newId('authVerification'),
        identifier: `reset-password:${token}`,
        value: member.userId,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      const reset = await h.app.inject({
        method: 'POST',
        url: '/api/auth/reset-password',
        headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
        payload: { token, newPassword: 'una-nuova-password-lunga' },
      });
      expect(reset.statusCode).toBe(200);
      expect(await exists(other.id)).toBe(false);
      expect(error(await member.client.get('/me/school'))).toEqual([401, 'not_signed_in']);
    });

    it('closes the sessions of a person whose last membership has ended', async () => {
      const member = await addMember(s, 'teacher', 'Prof. Uscente');
      const session = await sessionOf(member.userId);
      await h.owner.db
        .update(memberships)
        .set({ endsOn: addDays(todayInItaly(), -1) })
        .where(eq(memberships.userId, member.userId));
      expect(error(await as(h, session.cookie, s.schoolId).get('/me/school'))).toEqual([
        403,
        'not_a_member',
      ]);
      expect(await exists(session.id)).toBe(false);
    });
  });

  describe('devices (SEC-5)', () => {
    it('lists my sessions without tokens, and closes them all', async () => {
      const member = await addMember(s, 'teacher', 'Prof. Dispositivi');
      const second = await sessionOf(member.userId);
      const list = await member.client.get('/me/sessions');
      expect(list.statusCode).toBe(200);
      expect(list.body).not.toMatch(/token/i);
      expect(list.json()).toHaveLength(2);
      expect(list.json().filter((d: { current: boolean }) => d.current)).toHaveLength(1);
      const kept = await member.client.post('/me/sessions/close', { keepCurrent: true });
      expect(kept.json()).toEqual({ closed: 1 });
      expect(await exists(second.id)).toBe(false);
      expect((await member.client.get('/me/sessions')).json()).toHaveLength(1);
      expect((await member.client.post('/me/sessions/close', {})).json()).toEqual({ closed: 1 });
      expect(error(await member.client.get('/me/sessions'))).toEqual([401, 'not_signed_in']);
    });

    it('lets the presidenza close every session of a member, with a row in audit_log', async () => {
      const member = await addMember(s, 'teacher', 'Prof. Chiuso');
      const second = await sessionOf(member.userId);
      expect(
        error(
          await s.teacher.client.post(`/members/${member.userId}/sessions/close`, {
            reason: 'Prova',
          }),
        ),
      ).toEqual([403, 'role_required']);
      const response = await principal.client.post(`/members/${member.userId}/sessions/close`, {
        reason: 'PC di classe rimasto acceso',
      });
      expect(response.json()).toEqual({ closed: 2 });
      expect(await exists(second.id)).toBe(false);
      const [row] = await h.owner.db
        .select()
        .from(auditLog)
        .where(
          and(eq(auditLog.action, 'member.sessions_close'), eq(auditLog.targetId, member.userId)),
        );
      expect(row?.details).toMatchObject({ closed: 2, reason: 'PC di classe rimasto acceso' });
    });

    it('closes nothing of a person of another school', async () => {
      const otherSchool = newId('school');
      await h.owner.db
        .insert(schools)
        .values({ id: otherSchool, name: 'Altra', ministryCode: `TEST${otherSchool.slice(-8)}` });
      const stranger = await addMember(
        { h, schoolId: otherSchool, secretary: s.secretary },
        'principal',
        'Altro dirigente',
      );
      expect(
        error(
          await principal.client.post(`/members/${stranger.userId}/sessions/close`, {
            reason: 'Prova',
          }),
        ),
      ).toEqual([404, 'member_not_found']);
      expect((await stranger.client.get('/me/school')).statusCode).toBe(200);
    });

    it('neither closes the sessions nor changes the name of a person only invited here', async () => {
      // An account of another school, invited here and not yet accepted (SEC-8): typing its
      // email gives the school no power over it.
      const otherSchool = newId('school');
      await h.owner.db
        .insert(schools)
        .values({ id: otherSchool, name: 'Altra', ministryCode: `TEST${otherSchool.slice(-8)}` });
      const invited = await addMember(
        { h, schoolId: otherSchool, secretary: s.secretary },
        // A role the fixture writes straight in the other school, not through this school's office.
        'principal',
        'Prof. Invitata',
      );
      await h.owner.db.insert(memberships).values({
        id: newId('membership'),
        schoolId: s.schoolId,
        userId: invited.userId,
        role: 'teacher',
        invitedAt: new Date(),
      });
      const open = await sessionOf(invited.userId);
      expect(
        error(
          await principal.client.post(`/members/${invited.userId}/sessions/close`, {
            reason: 'Prova',
          }),
        ),
      ).toEqual([404, 'member_not_found']);
      expect(await exists(open.id)).toBe(true);
      expect(
        error(
          await s.secretary.post(`/members/${invited.userId}/display-name`, {
            displayName: 'Nome scelto da un’altra scuola',
            reason: 'Prova',
          }),
        ),
      ).toEqual([404, 'member_not_found']);
      expect((await invited.client.get('/me')).json()).toMatchObject({
        user: { displayName: 'Prof. Invitata' },
      });
    });
  });
});
