import { addDays } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';

const DAY = '2026-10-21';

/** Decided by a body, linked to the notes, seen only by who has to see it. */
describe.skipIf(!HAS_TEST_DATABASE)('disciplinary measures, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: Awaited<ReturnType<typeof addMember>>;
  const ids: Record<string, string> = {};
  const measure = (extra: Record<string, unknown> = {}) => ({
    studentId: s.studentId,
    body: 'class_council',
    kind: 'suspension',
    decidedOn: DAY,
    startsOn: '2026-10-23',
    endsOn: '2026-10-27',
    days: 3,
    description: 'Comportamento offensivo verso un compagno, reiterato.',
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    coordinator = await addMember(s, 'class_coordinator', 'Prof.ssa Coordinatrice');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    const note = (kind: string, text: string) =>
      created(
        s.teacher.client.post('/notes', {
          classGroupId: s.classId,
          kind,
          date: '2026-10-20',
          text,
          studentIds: [s.studentId],
        }),
      );
    ids.disciplinary = await note('disciplinary', 'Insulti a un compagno durante la lezione');
    ids.didactic = await note('didactic', 'Compiti non svolti');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is recorded by the presidenza or the class coordinator, not by any teacher', async () => {
    expect(error(await s.teacher.client.post('/disciplinary-measures', measure()))).toEqual([
      403,
      'recorder_required',
    ]);
    ids.suspension = await created(
      coordinator.client.post('/disciplinary-measures', measure({ noteIds: [ids.disciplinary] })),
    );
    await created(
      s.secretary.post(
        '/disciplinary-measures',
        measure({ kind: 'warning', days: undefined, startsOn: undefined, endsOn: undefined }),
      ),
    );
  });

  it('applies the rules of the measure', async () => {
    expect(
      error(
        await s.secretary.post('/disciplinary-measures', measure({ days: 16, endsOn: undefined })),
      ),
    ).toEqual([400, 'body_not_competent']);
    await created(
      s.secretary.post(
        '/disciplinary-measures',
        measure({ body: 'school_council', days: 16, endsOn: undefined }),
      ),
    );
    expect(
      error(await s.secretary.post('/disciplinary-measures', measure({ days: undefined }))),
    ).toEqual([400, 'days_required']);
    expect(
      error(await s.secretary.post('/disciplinary-measures', measure({ noteIds: [ids.didactic] }))),
    ).toEqual([400, 'note_not_linkable']);
  });

  it('is seen by the presidenza, the class teachers and the family only', async () => {
    const forParent = (
      await s.parent.client.get(`/students/${s.studentId}/disciplinary-measures`)
    ).json();
    expect(forParent.map((m: { kind: string; days: number | null }) => [m.kind, m.days])).toEqual([
      ['suspension', 3],
      ['warning', null],
      ['suspension', 16],
    ]);
    expect(forParent[0].noteIds).toEqual([ids.disciplinary]);
    expect(
      (await s.teacher.client.get(`/students/${s.studentId}/disciplinary-measures`)).statusCode,
    ).toBe(200);
    expect(
      error(await s.otherTeacher.client.get(`/students/${s.studentId}/disciplinary-measures`)),
    ).toEqual([403, 'not_your_student']);
    const stranger = await addMember(s, 'guardian', 'Altro genitore');
    expect(
      error(await stranger.client.get(`/students/${s.studentId}/disciplinary-measures`)),
    ).toEqual([403, 'not_your_student']);
  });

  it('is cancelled by the administration, once', async () => {
    expect(
      error(
        await coordinator.client.post(`/disciplinary-measures/${ids.suspension}/cancel`, {
          reason: 'annullato dal consiglio',
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      s.secretary.post(`/disciplinary-measures/${ids.suspension}/cancel`, {
        reason: 'ricorso accolto',
      }),
    );
    const after = (
      await s.parent.client.get(`/students/${s.studentId}/disciplinary-measures`)
    ).json();
    expect(after[0].cancellation).toMatchObject({ reason: 'ricorso accolto' });
  });

  it('takes an appeal of the family to the organo di garanzia, decided once', async () => {
    const today = todayInItaly();
    const warning = (decidedOn: string) =>
      measure({
        kind: 'warning',
        decidedOn,
        startsOn: undefined,
        endsOn: undefined,
        days: undefined,
      });
    const recent = await created(coordinator.client.post('/disciplinary-measures', warning(today)));
    const old = await created(
      coordinator.client.post('/disciplinary-measures', warning(addDays(today, -20))),
    );
    const grounds = { grounds: 'Il fatto non è avvenuto come descritto nel verbale.' };
    expect(
      error(await s.teacher.client.post(`/disciplinary-measures/${recent}/appeals`, grounds)),
    ).toEqual([403, 'appeal_not_allowed']);
    expect(
      error(await s.parent.client.post(`/disciplinary-measures/${old}/appeals`, grounds)),
    ).toEqual([422, 'appeal_out_of_time']);
    const appeal = await created(
      s.parent.client.post(`/disciplinary-measures/${recent}/appeals`, grounds),
    );
    expect(
      error(await s.parent.client.post(`/disciplinary-measures/${recent}/appeals`, grounds)),
    ).toEqual([409, 'already_exists']);
    const decision = { outcome: 'accepted', decidedOn: today, reason: 'Testimonianze concordi.' };
    expect(
      error(await coordinator.client.post(`/disciplinary-appeals/${appeal}/decision`, decision)),
    ).toEqual([403, 'role_required']);
    const principal = await addMember(s, 'principal', 'Dirigente');
    await created(principal.client.post(`/disciplinary-appeals/${appeal}/decision`, decision));
    expect(
      error(
        await principal.client.post(`/disciplinary-appeals/${appeal}/decision`, {
          ...decision,
          outcome: 'rejected',
        }),
      ),
    ).toEqual([422, 'appeal_decided']);
    // Accepted: the measure is annulled with the reason.
    const measures = (
      await s.parent.client.get(`/students/${s.studentId}/disciplinary-measures`)
    ).json();
    expect(measures.find((m: { id: string }) => m.id === recent).cancellation.reason).toMatch(
      /^Ricorso accolto/,
    );
    const appeals = (await s.parent.client.get(`/disciplinary-measures/${recent}/appeals`)).json();
    expect(appeals).toMatchObject([{ id: appeal, outcome: 'accepted' }]);
  });
});
