import { auditLog } from '@registro/db';
import { addDays } from '@registro/domain';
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
import { todayInItaly } from '../common/access';

/**
 * The topic of a lesson is corrected by who signed it, within the school's window after the day of
 * the lesson (the day itself until the school chooses): the new text is a new version, the
 * previous one is kept with author and time (never overwritten).
 */
describe.skipIf(!HAS_TEST_DATABASE)('topic correction with history (REG-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const today = todayInItaly();
  const lesson = (date: string, slot: number) =>
    created(
      s.teacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date,
        slot,
        topic: 'Il Partenone',
      }),
    );
  const lessonOn = async (date: string, id: string) =>
    (await s.teacher.client.get(`/classes/${s.classId}/lessons?from=${date}&to=${date}`))
      .json()
      .find((l: { id: string }) => l.id === id);

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('corrects the topic the same day, keeping the previous version', async () => {
    const id = await lesson(today, 1);
    expect(await lessonOn(today, id)).toMatchObject({
      topicHistory: [],
      topicCorrectableUntil: today,
    });
    await created(
      s.teacher.client.post(`/lessons/${id}/topic`, { topic: 'Il Partenone e l’Eretteo' }),
    );
    const row = await lessonOn(today, id);
    expect(row.topic).toBe('Il Partenone e l’Eretteo');
    expect(row.topicHistory).toMatchObject([
      { topic: 'Il Partenone', changedBy: s.teacher.userId },
    ]);
    const [audit] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.targetId, id), eq(auditLog.action, 'lesson.correct_topic')));
    expect(audit?.details).toMatchObject({
      previousTopic: 'Il Partenone',
      topic: 'Il Partenone e l’Eretteo',
    });
  });

  it('keeps every version, oldest first, and refuses a correction that changes nothing', async () => {
    const id = await lesson(today, 4);
    await created(s.teacher.client.post(`/lessons/${id}/topic`, { topic: 'Seconda versione' }));
    await created(s.teacher.client.post(`/lessons/${id}/topic`, { topic: 'Terza versione' }));
    expect(
      error(await s.teacher.client.post(`/lessons/${id}/topic`, { topic: 'Terza versione' })),
    ).toEqual([422, 'topic_unchanged']);
    const row = await lessonOn(today, id);
    expect(row.topic).toBe('Terza versione');
    expect(row.topicHistory.map((v: { topic: string }) => v.topic)).toEqual([
      'Il Partenone',
      'Seconda versione',
    ]);
  });

  it('is refused after the day and to who did not sign the lesson', async () => {
    const past = await lesson(addDays(today, -1), 2);
    expect(
      error(await s.teacher.client.post(`/lessons/${past}/topic`, { topic: 'Corretto dopo' })),
    ).toEqual([422, 'topic_correction_closed']);
    const own = await lesson(today, 3);
    expect(
      error(await s.otherTeacher.client.post(`/lessons/${own}/topic`, { topic: 'Non mio' })),
    ).toEqual([403, 'not_your_lesson']);
    expect(
      error(await principal.client.post(`/lessons/${own}/topic`, { topic: 'Della presidenza' })),
    ).toEqual([403, 'not_your_lesson']);
  });

  it('refuses a cancelled lesson', async () => {
    const id = await lesson(today, 5);
    await created(s.teacher.client.post(`/lessons/${id}/cancel`, { reason: 'Ora sbagliata' }));
    expect(
      error(await s.teacher.client.post(`/lessons/${id}/topic`, { topic: 'Dopo l’annullamento' })),
    ).toEqual([400, 'lesson_cancelled']);
  });

  it('follows the window the school chooses', async () => {
    const past = await lesson(addDays(today, -2), 6);
    expect(
      error(
        await s.teacher.client.post('/school/register-settings', { topicCorrectionDays: 2 }),
      )[0],
    ).toBe(403);
    await created(principal.client.post('/school/register-settings', { topicCorrectionDays: 2 }));
    expect((await s.teacher.client.get('/school/register-settings')).json()).toEqual({
      topicCorrectionDays: 2,
      justificationChannel: 'both',
      annulOthersRoles: [],
    });
    expect((await lessonOn(addDays(today, -2), past)).topicCorrectableUntil).toBe(today);
    await created(s.teacher.client.post(`/lessons/${past}/topic`, { topic: 'Corretto in tempo' }));
    await created(principal.client.post('/school/register-settings', { topicCorrectionDays: 0 }));
  });
});
