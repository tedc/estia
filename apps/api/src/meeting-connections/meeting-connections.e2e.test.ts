import { createHash } from 'node:crypto';
import {
  BodyMeetingSchema,
  ConnectionReportDetailSchema,
  ConnectionReportListSchema,
  ConnectionReportPreviewSchema,
  ConveneMeetingSchema,
} from '@registro/contracts';
import { auditLog, communications, meetingAttendance, memberships, users } from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const mapping = {
  headerRow: 1,
  emailColumn: 0,
  nameColumn: 1,
  joinedColumn: 2,
  leftColumn: 3,
  durationColumn: 4,
  durationUnit: 'seconds',
};
const video = 'https://video.example.test/reserved-token';

describe('body meeting video URL contract', () => {
  const input = { scheduledAt: '2026-12-01T12:00:00Z', place: 'Online', agenda: ['Discussione'] };
  it('only accepts HTTPS URLs with a hostname and no credentials, at most 2048 characters', () => {
    expect(ConveneMeetingSchema.safeParse({ ...input, onlineUrl: video }).success).toBe(true);
    for (const onlineUrl of [
      'http://video.test',
      'https://user:password@video.test',
      'https://user@video.test',
      'not a URL',
      'https://',
      `https://video.test/${'a'.repeat(2048)}`,
    ])
      expect(ConveneMeetingSchema.safeParse({ ...input, onlineUrl }).success).toBe(false);
    expect(ConveneMeetingSchema.safeParse(input).success).toBe(true);
  });
});

describe.skipIf(!HAS_TEST_DATABASE)('connection report API', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let chair: Awaited<ReturnType<typeof addMember>>;
  let bodyId: string;
  let meeting: string;
  let report: string;
  let teacherAttendanceId: string;
  const path = (id = meeting) => `/body-meetings/${id}/connection-reports`;
  const input = (csv: string, more: Record<string, unknown> = {}) => ({
    provider: 'google_meet',
    fileName: 'riservato.csv',
    csv,
    mapping,
    confirmedMeeting: true,
    ...more,
  });
  const csv = (email: string, name = 'Nome non usato per il match') =>
    `Email,Name,Joined,Left,Seconds\n${email},${name},2026-11-09T10:00:00Z,2026-11-09T10:10:00Z,600`;
  const convene = () =>
    created(
      s.secretary.post(`/bodies/${bodyId}/meetings`, {
        scheduledAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
        place: 'Videoconferenza',
        onlineUrl: video,
        agenda: ['Andamento didattico'],
        notify: true,
      }),
    );

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    chair = await addMember(s, 'teacher', 'Presidente');
    bodyId = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'committee',
        name: 'Commissione di prova',
      }),
    );
    for (const [user, role] of [
      [chair, 'chair'],
      [s.teacher, 'secretary'],
      [s.otherTeacher, 'member'],
    ] as const)
      await created(
        s.secretary.post(`/bodies/${bodyId}/members`, {
          userId: user.userId,
          displayName: role,
          role,
          startsOn: '2026-09-01',
        }),
      );
    await created(
      s.secretary.post(`/bodies/${bodyId}/members`, {
        displayName: 'Esperto senza account',
        role: 'member',
        startsOn: '2026-09-01',
      }),
    );
    meeting = await convene();
    const detail = BodyMeetingSchema.parse(
      (await s.teacher.client.get(`/body-meetings/${meeting}`)).json(),
    );
    teacherAttendanceId = detail.attendance.find((a) => a.userId === s.teacher.userId)
      ?.id as string;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('exposes the private link only through protected meetings, never in audit or communications', async () => {
    expect((await s.teacher.client.get(`/body-meetings/${meeting}`)).json().onlineUrl).toBe(video);
    expect((await s.parent.client.get(`/body-meetings/${meeting}`)).statusCode).toBe(404);
    expect((await other.secretary.get(`/body-meetings/${meeting}`)).statusCode).toBe(404);
    const notices = await h.owner.db
      .select()
      .from(communications)
      .where(eq(communications.schoolId, s.schoolId));
    expect(notices.length).toBeGreaterThan(0);
    expect(JSON.stringify(notices)).not.toContain(video);
    const audits = await h.owner.db.select().from(auditLog).where(eq(auditLog.targetId, meeting));
    expect(JSON.stringify(audits)).not.toContain(video);
  });

  it('hides metadata from ordinary convened readers and refuses outsiders and other schools', async () => {
    const reader = await s.otherTeacher.client.get(path());
    expect(reader.statusCode).toBe(200);
    expect(ConnectionReportListSchema.parse(reader.json())).toEqual({
      canManage: false,
      reports: [],
    });
    expect(error(await s.parent.client.get(path()))).toEqual([403, 'attachment_access_denied']);
    expect(error(await other.secretary.get(path()))).toEqual([404, 'body_meeting_not_found']);
    expect(
      error(await s.otherTeacher.client.post(`${path()}/preview`, input(csv(s.teacher.email)))),
    ).toEqual([403, 'body_role_required']);
    expect((await chair.client.get(path())).json().canManage).toBe(true);
    expect((await s.teacher.client.get(path())).json().canManage).toBe(true);
    expect(error(await s.otherTeacher.client.post(path(), input(csv(s.teacher.email))))).toEqual([
      403,
      'body_role_required',
    ]);
  });

  it('previews normalized exact email matches, flags duplicates, and never matches names', async () => {
    const content = `${csv(` ${s.teacher.email.toUpperCase()} `)}\n${s.teacher.email},Duplicate,2026-11-09T10:11:00Z,2026-11-09T10:12:00Z,60\nunknown@example.test,member,,,\n,member,,,`;
    const before = await h.owner.db
      .select()
      .from(meetingAttendance)
      .where(eq(meetingAttendance.meetingId, meeting));
    const response = await s.secretary.post(`${path()}/preview`, input(content));
    expect(response.statusCode).toBe(200);
    const preview = ConnectionReportPreviewSchema.parse(response.json());
    expect(preview.canImport).toBe(true);
    expect(
      preview.rows.slice(0, 2).every((r) => r.attendanceId === teacherAttendanceId && r.duplicate),
    ).toBe(true);
    expect(preview.rows[0]?.email).toBe(s.teacher.email);
    expect(preview.rows[2]).toMatchObject({ attendanceId: null, match: 'unmatched' });
    expect(preview.rows[3]).toMatchObject({ attendanceId: null, match: 'missing_email' });
    expect(preview.comparison.find((r) => r.attendanceId === teacherAttendanceId)).toMatchObject({
      connection: 'multiple_records',
      durationSeconds: null,
    });
    expect(
      await h.owner.db
        .select()
        .from(meetingAttendance)
        .where(eq(meetingAttendance.meetingId, meeting)),
    ).toEqual(before);
    report = await created(s.secretary.post(path(), input(content)));
    expect(
      await h.owner.db
        .select()
        .from(meetingAttendance)
        .where(eq(meetingAttendance.meetingId, meeting)),
    ).toEqual(before);
    const outsider = ConnectionReportPreviewSchema.parse(
      (await s.secretary.post(`${path()}/preview`, input(csv(other.teacher.email)))).json(),
    );
    expect(outsider.rows[0]).toMatchObject({ match: 'unmatched', attendanceId: null });
  });

  it('keeps saved matches and normalized evidence when emails or the current roll call change', async () => {
    const before = ConnectionReportDetailSchema.parse(
      (await s.secretary.get(`${path()}/${report}`)).json(),
    );
    await h.owner.db
      .update(users)
      .set({ email: 'unknown@example.test' })
      .where(eq(users.id, s.teacher.userId));
    try {
      await created(
        s.teacher.client.post(`/body-meetings/${meeting}/attendance`, {
          entries: [{ attendanceId: teacherAttendanceId, present: true }],
        }),
      );
      const after = ConnectionReportDetailSchema.parse(
        (await s.secretary.get(`${path()}/${report}`)).json(),
      );
      expect(after.rows).toEqual(before.rows);
      expect(after.comparison.find((r) => r.attendanceId === teacherAttendanceId)).toMatchObject({
        present: true,
        source: 'register',
        connection: 'multiple_records',
        durationSeconds: null,
      });
      expect(after.rows[2]?.attendanceId).toBeNull();
    } finally {
      await h.owner.db
        .update(users)
        .set({ email: s.teacher.email })
        .where(eq(users.id, s.teacher.userId));
    }
    expect(error(await s.otherTeacher.client.get(`${path()}/${report}`))).toEqual([
      403,
      'body_role_required',
    ]);
    expect(
      error(await s.otherTeacher.client.post(`${path()}/${report}/cancel`, { reason: 'No' })),
    ).toEqual([400, 'validation_failed']);
    expect(
      error(await s.otherTeacher.client.post(`${path()}/${report}/cancel`, { reason: 'Errore' })),
    ).toEqual([403, 'body_role_required']);
    const another = await convene();
    expect(error(await s.secretary.get(`${path(another)}/${report}`))).toEqual([
      404,
      'connection_report_not_found',
    ]);
  });

  it('rejects invalid, empty, oversized or unconfirmed imports', async () => {
    for (const content of [
      'Email,Name,Joined,Left,Seconds',
      csv(s.teacher.email).replace('2026-11-09T10:00:00Z', 'not-a-date'),
    ]) {
      const preview = await s.secretary.post(`${path()}/preview`, input(content));
      expect(preview.json().canImport).toBe(false);
      expect(error(await s.secretary.post(path(), input(content)))).toEqual([
        422,
        'connection_report_invalid',
      ]);
    }
    expect(error(await s.secretary.post(path(), input('a'.repeat(100_001))))).toEqual([
      400,
      'validation_failed',
    ]);
    expect(
      error(
        await s.secretary.post(path(), input(csv(s.teacher.email), { confirmedMeeting: false })),
      ),
    ).toEqual([400, 'validation_failed']);
    const outOfRange = csv(s.teacher.email).replaceAll('2026-11-09', '0000-11-09');
    expect(error(await s.secretary.post(path(), input(outOfRange)))).toEqual([
      422,
      'connection_report_invalid',
    ]);
  });

  it('roundtrips ambiguous and no_account snapshots without re-matching changed accounts', async () => {
    const id = await convene();
    const hiddenAttendanceId = newId('meetingAttendance');
    await h.owner.db.insert(meetingAttendance).values({
      id: hiddenAttendanceId,
      schoolId: s.schoolId,
      meetingId: id,
      userId: other.teacher.userId,
      displayName: 'Convocato con account non visibile',
      role: 'member',
    });
    await h.owner.db
      .update(users)
      .set({ email: ` ${chair.email.toUpperCase()} ` })
      .where(eq(users.id, s.otherTeacher.userId));
    try {
      const content = input(csv(chair.email));
      const preview = ConnectionReportPreviewSchema.parse(
        (await s.secretary.post(`${path(id)}/preview`, content)).json(),
      );
      expect(preview.rows[0]).toMatchObject({ match: 'ambiguous', attendanceId: null });
      const ambiguous = preview.comparison.filter((c) => c.connection === 'ambiguous');
      expect(ambiguous).toHaveLength(2);
      expect(
        preview.comparison.find((c) => c.attendanceId === hiddenAttendanceId)?.connection,
      ).toBe('no_account');
      expect(preview.comparison.filter((c) => c.connection === 'no_account')).toHaveLength(2);
      const reportId = await created(s.secretary.post(path(id), content));
      const before = ConnectionReportDetailSchema.parse(
        (await s.secretary.get(`${path(id)}/${reportId}`)).json(),
      );
      expect(before.comparison).toEqual(preview.comparison);
      expect(before.rows).toEqual(preview.rows);
      await h.owner.db
        .update(users)
        .set({ email: s.otherTeacher.email })
        .where(eq(users.id, s.otherTeacher.userId));
      await h.owner.db
        .update(users)
        .set({
          email: `changed-${chair.userId}@example.test`,
          displayName: 'Nome account cambiato',
        })
        .where(eq(users.id, chair.userId));
      await h.owner.db.insert(memberships).values({
        id: newId('membership'),
        schoolId: s.schoolId,
        userId: other.teacher.userId,
        role: 'teacher',
      });
      const attendanceId = ambiguous[0]?.attendanceId as string;
      await created(
        s.secretary.post(`/body-meetings/${id}/attendance`, {
          entries: [{ attendanceId, present: true }],
        }),
      );
      const after = ConnectionReportDetailSchema.parse(
        (await s.secretary.get(`${path(id)}/${reportId}`)).json(),
      );
      expect(after.rows).toEqual(before.rows);
      expect(after.comparison).toEqual(
        before.comparison.map((c) =>
          c.attendanceId === attendanceId ? { ...c, present: true, source: 'register' } : c,
        ),
      );
      expect(after.comparison.filter((c) => c.connection === 'ambiguous')).toHaveLength(2);
      expect(after.comparison.find((c) => c.attendanceId === hiddenAttendanceId)?.connection).toBe(
        'no_account',
      );
    } finally {
      await h.owner.db
        .update(users)
        .set({ email: s.otherTeacher.email })
        .where(eq(users.id, s.otherTeacher.userId));
      await h.owner.db
        .update(users)
        .set({ email: chair.email, displayName: 'Presidente' })
        .where(eq(users.id, chair.userId));
    }
  });

  it('handles duplicate import and cancellation races, keeps history and permits reimport', async () => {
    const content = csv(s.teacher.email);
    const responses = await Promise.all([
      s.secretary.post(path(), input(content)),
      chair.client.post(path(), input(content)),
    ]);
    expect(responses.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(responses.find((r) => r.statusCode === 409)?.json().error.code).toBe(
      'connection_report_exists',
    );
    const id: string = responses.find((r) => r.statusCode === 201)?.json().id;
    const detail = ConnectionReportDetailSchema.parse(
      (await chair.client.get(`${path()}/${id}`)).json(),
    );
    expect(detail.report.sha256).toBe(createHash('sha256').update(content).digest('hex'));
    expect(detail.rows[0]).toMatchObject({
      attendanceId: teacherAttendanceId,
      match: 'matched',
      durationSeconds: 600,
    });
    const cancellations = await Promise.all([
      s.secretary.post(`${path()}/${id}/cancel`, { reason: 'Seduta sbagliata' }),
      chair.client.post(`${path()}/${id}/cancel`, { reason: 'Seduta sbagliata' }),
    ]);
    expect(cancellations.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(cancellations.find((r) => r.statusCode === 409)?.json().error.code).toBe(
      'connection_report_cancelled',
    );
    const history = ConnectionReportDetailSchema.parse(
      (await s.secretary.get(`${path()}/${id}`)).json(),
    );
    expect(history.report.cancellation?.reason).toBe('Seduta sbagliata');
    expect(history.rows).toEqual(detail.rows);
    expect(await created(s.secretary.post(path(), input(content)))).not.toBe(id);
    expect(
      error(await s.secretary.post(path(), input(content, { fileName: 'rinominato.csv' }))),
    ).toEqual([409, 'connection_report_exists']);
    await created(s.secretary.post(path(), input(content, { provider: 'microsoft_teams' })));
    await created(
      s.secretary.post(
        path(),
        input(content, { mapping: { ...mapping, durationUnit: 'minutes' } }),
      ),
    );
    expect((await s.otherTeacher.client.get(path())).json()).toEqual({
      canManage: false,
      reports: [],
    });
    const listed = ConnectionReportListSchema.parse((await s.secretary.get(path())).json());
    expect(listed.reports.some((r) => r.id === id && r.cancellation !== null)).toBe(true);
    expect(listed.reports).toEqual(
      [...listed.reports].sort(
        (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
      ),
    );
  });

  it('persists normalized times and large safe-integer durations without database overflow', async () => {
    const content = csv(chair.email)
      .replace(',600', ',9007199254740991')
      .replace('10:00:00Z', '12:00:00.123456+02:00');
    const id = await created(s.secretary.post(path(), input(content)));
    const detail = ConnectionReportDetailSchema.parse(
      (await s.secretary.get(`${path()}/${id}`)).json(),
    );
    expect(detail.rows[0]).toMatchObject({
      firstJoinedAt: '2026-11-09T10:00:00.123456Z',
      lastLeftAt: '2026-11-09T10:10:00.000Z',
      durationSeconds: Number.MAX_SAFE_INTEGER,
    });
  });

  it('allows evidence after approved minutes, refuses cancelled meetings, independently cancels evidence', async () => {
    await created(
      s.secretary.post(`/body-meetings/${meeting}/minutes`, {
        body: 'Verbale della seduta di prova.',
      }),
    );
    await created(s.secretary.post(`/body-meetings/${meeting}/minutes/1/approve`, {}));
    await created(s.secretary.post(path(), input(csv(chair.email), { provider: 'other' })));
    const cancelled = await convene();
    const evidence = await created(s.secretary.post(path(cancelled), input(csv(chair.email))));
    await created(
      s.secretary.post(`/body-meetings/${cancelled}/cancel`, { reason: 'Seduta rinviata' }),
    );
    expect(error(await s.secretary.post(path(cancelled), input(csv(s.teacher.email))))).toEqual([
      422,
      'meeting_cancelled',
    ]);
    await created(
      s.secretary.post(`${path(cancelled)}/${evidence}/cancel`, {
        reason: 'Resoconto non pertinente',
      }),
    );
  });

  it('serializes import against meeting cancellation without internal errors', async () => {
    const id = await convene();
    const [imported, cancelled] = await Promise.all([
      s.secretary.post(path(id), input(csv(chair.email))),
      s.secretary.post(`/body-meetings/${id}/cancel`, { reason: 'Seduta rinviata' }),
    ]);
    expect(cancelled.statusCode).toBe(201);
    expect([201, 422]).toContain(imported.statusCode);
    if (imported.statusCode === 422) expect(imported.json().error.code).toBe('meeting_cancelled');
    expect((await s.secretary.get(`/body-meetings/${id}`)).json().cancellation).not.toBeNull();
  });

  it('explicitly documents every success shape and the stable conflict responses in OpenAPI', async () => {
    const response = await h.app.inject({ method: 'GET', url: '/docs-json' });
    expect(response.statusCode).toBe(200);
    const routes = response.json().paths;
    const base = '/body-meetings/{id}/connection-reports';
    for (const [route, method, status] of [
      [base, 'get', '200'],
      [base, 'post', '201'],
      [`${base}/preview`, 'post', '200'],
      [`${base}/{reportId}`, 'get', '200'],
      [`${base}/{reportId}/cancel`, 'post', '201'],
    ])
      expect(
        routes[route as string][method as string].responses[status as string].content[
          'application/json'
        ].schema,
      ).toBeDefined();
    expect(routes[base].post.responses['409']).toBeDefined();
    expect(routes[`${base}/{reportId}/cancel`].post.responses['409']).toBeDefined();
  });

  it('audits reserved reads including GLO, import and cancellation without CSV, filename or emails', async () => {
    const glo = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'glo',
        name: 'GLO di prova',
        studentId: s.studentId,
      }),
    );
    const gm = await created(
      s.secretary.post(`/bodies/${glo}/meetings`, {
        scheduledAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
        place: 'Online',
        agenda: ['Discussione'],
        notify: false,
      }),
    );
    const gr = await created(s.secretary.post(path(gm), input(csv(s.teacher.email))));
    expect((await s.secretary.get(path(gm))).statusCode).toBe(200);
    expect((await s.secretary.get(`${path(gm)}/${gr}`)).statusCode).toBe(200);
    expect((await other.secretary.get(`${path(gm)}/${gr}`)).statusCode).toBe(404);
    const rows = (
      await h.owner.db.select().from(auditLog).where(eq(auditLog.schoolId, s.schoolId))
    ).filter((r) => r.action.startsWith('body.connection_'));
    expect(rows.map((r) => r.action)).toEqual(
      expect.arrayContaining([
        'body.connection_reports_read',
        'body.connection_report_read',
        'body.connection_report_preview',
        'body.connection_report_import',
        'body.connection_report_cancel',
      ]),
    );
    expect(rows.some((r) => r.targetId === gr && r.action === 'body.connection_report_read')).toBe(
      true,
    );
    const json = JSON.stringify(rows);
    for (const secret of [s.teacher.email, 'riservato.csv', 'Email,Name', video])
      expect(json).not.toContain(secret);
  });
});
