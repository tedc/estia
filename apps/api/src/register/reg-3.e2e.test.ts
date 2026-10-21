import { addDays } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';

// TASK REG-3: togli lo skip e fallo passare (prima la decisione in docs/decisions.md)
/**
 * The topic of a lesson is corrected by who signed it, within the day of the lesson: the new text
 * is a new version, the previous one is kept with author and time (never overwritten).
 */
describe.skipIf(!HAS_TEST_DATABASE)('topic correction with history (REG-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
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

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it.skip('corrects the topic the same day, keeping the previous version', async () => {
    const id = await lesson(today, 1);
    await created(
      s.teacher.client.post(`/lessons/${id}/topic`, { topic: 'Il Partenone e l’Eretteo' }),
    );
    const [row] = (
      await s.teacher.client.get(`/classes/${s.classId}/lessons?from=${today}&to=${today}`)
    ).json();
    expect(row.topic).toBe('Il Partenone e l’Eretteo');
    expect(row.topicHistory).toMatchObject([
      { topic: 'Il Partenone', changedBy: s.teacher.userId },
    ]);
  });

  it.skip('is refused after the day and to who did not sign the lesson', async () => {
    const past = await lesson(addDays(today, -1), 2);
    expect(
      error(await s.teacher.client.post(`/lessons/${past}/topic`, { topic: 'Corretto dopo' })),
    ).toEqual([422, 'topic_correction_closed']);
    const own = await lesson(today, 3);
    expect(
      error(await s.otherTeacher.client.post(`/lessons/${own}/topic`, { topic: 'Non mio' })),
    ).toEqual([403, 'not_your_lesson']);
  });
});
