import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** What happened to the whole class, on record: assemblies, strikes, trips, communications read. */
describe.skipIf(!HAS_TEST_DATABASE)('class register annotations, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const annotation = (extra: Record<string, unknown>) => ({
    classGroupId: s.classId,
    date: DAY,
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const publish = async (title: string, audience: Record<string, unknown>) =>
      (await s.secretary.post('/communications', { title, body: 'Testo.', audience })).json().id;
    ids.circular = await publish('Sciopero del 30 ottobre', {
      scope: 'school',
      roles: ['guardian'],
    });
    ids.personal = await publish('Convocazione', { scope: 'people', userIds: [s.parent.userId] });
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records annotations of the class, for its staff', async () => {
    ids.assembly = await created(
      s.teacher.client.post(
        '/class-events',
        annotation({ kind: 'class_assembly', fromSlot: 5, toSlot: 6 }),
      ),
    );
    await created(
      s.teacher.client.post(
        '/class-events',
        annotation({ kind: 'evacuation_drill', fromSlot: 2, toSlot: 2 }),
      ),
    );
    expect(
      error(await s.otherTeacher.client.post('/class-events', annotation({ kind: 'strike' }))),
    ).toEqual([403, 'not_your_class']);
    expect(
      error(await s.teacher.client.post('/class-events', annotation({ kind: 'other' }))),
    ).toEqual([400, 'note_required']);
    expect(
      error(
        await s.teacher.client.post(
          '/class-events',
          annotation({ kind: 'field_trip', fromSlot: 3 }),
        ),
      ),
    ).toEqual([400, 'invalid_slots']);
  });

  it('records a communication read in class, and only one meant for the class', async () => {
    expect(
      error(
        await s.teacher.client.post('/class-events', annotation({ kind: 'communication_read' })),
      ),
    ).toEqual([400, 'communication_required']);
    expect(
      error(
        await s.teacher.client.post(
          '/class-events',
          annotation({ kind: 'strike', communicationId: ids.circular }),
        ),
      ),
    ).toEqual([400, 'communication_not_allowed']);
    expect(
      error(
        await s.teacher.client.post(
          '/class-events',
          annotation({ kind: 'communication_read', communicationId: ids.personal }),
        ),
      ),
    ).toEqual([400, 'communication_not_for_class']);
    ids.read = await created(
      s.teacher.client.post(
        '/class-events',
        annotation({
          kind: 'communication_read',
          communicationId: ids.circular,
          fromSlot: 1,
          toSlot: 1,
        }),
      ),
    );
    const receipts = (await s.secretary.get(`/communications/${ids.circular}/receipts`)).json();
    expect(receipts.readInClass).toEqual([
      { classEventId: ids.read, classGroupId: s.classId, date: DAY, fromSlot: 1 },
    ]);
  });

  it('shows the annotations to the families of the class, and cancels them once', async () => {
    const listed = (
      await s.parent.client.get(`/classes/${s.classId}/class-events?from=${DAY}&to=${DAY}`)
    ).json();
    expect(listed.map((e: { kind: string }) => e.kind)).toEqual([
      'communication_read',
      'evacuation_drill',
      'class_assembly',
    ]);
    expect(listed[0].communicationTitle).toBe('Sciopero del 30 ottobre');
    expect(
      error(
        await s.otherTeacher.client.post(`/class-events/${ids.assembly}/cancel`, {
          reason: 'non mia',
        }),
      ),
    ).toEqual([403, 'not_your_record']);
    await created(
      s.teacher.client.post(`/class-events/${ids.assembly}/cancel`, { reason: 'rinviata' }),
    );
    expect(
      error(
        await s.teacher.client.post(`/class-events/${ids.assembly}/cancel`, { reason: 'ancora' }),
      ),
    ).toEqual([422, 'rule_violated']);
  });

  it('reads a campus communication in the classes of that plesso only', async () => {
    const campusId = await created(s.secretary.post('/campuses', { name: 'Plesso di via Verdi' }));
    const campusClass = await created(
      s.secretary.post('/classes', { schoolYearId: s.yearId, level: 2, section: 'V', campusId }),
    );
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.teacher.userId,
        classGroupId: campusClass,
        subjectId: s.subjectId,
      }),
    );
    const notice = (
      await s.secretary.post('/communications', {
        title: 'Lavori nel cortile del plesso',
        body: 'Testo.',
        audience: { scope: 'campus', campusId, include: ['teachers'] },
      })
    ).json().id;
    const read = (classGroupId: string, slot: number) =>
      s.teacher.client.post('/class-events', {
        classGroupId,
        date: DAY,
        kind: 'communication_read',
        communicationId: notice,
        fromSlot: slot,
        toSlot: slot,
      });
    await created(read(campusClass, 2));
    expect(error(await read(s.classId, 3))).toEqual([400, 'communication_not_for_class']);
  });
});
