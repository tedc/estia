import { protocolClasses } from '@registro/db';
import { addDays, isoWeekday, newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { type SchoolFixture, setUpSchool } from '../../test/school';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
let DAY = addDays(today, 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);

/** A titolario with only some classes (a signed circular adds I and I.1) still protocols the rest. */
describe.skipIf(!HAS_TEST_DATABASE)('titolario completed on demand', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('adds VII and VII.4 for a request of the personnel when the school has only I and I.1', async () => {
    const parentId = newId('protocolClass');
    await h.owner.db.insert(protocolClasses).values([
      {
        id: parentId,
        schoolId: s.schoolId,
        code: 'I',
        title: 'Amministrazione',
        parentId: null,
        createdBy: s.teacher.userId,
      },
      {
        id: newId('protocolClass'),
        schoolId: s.schoolId,
        code: 'I.1',
        title: 'Normativa e disposizioni attuative',
        parentId,
        createdBy: s.teacher.userId,
      },
    ]);
    const submitted = await s.teacher.client.post('/staff-requests', {
      kind: 'holiday',
      startsOn: DAY,
      endsOn: DAY,
    });
    expect(submitted.statusCode).toBe(201);
    const codes = (
      await h.owner.db
        .select({ code: protocolClasses.code })
        .from(protocolClasses)
        .where(eq(protocolClasses.schoolId, s.schoolId))
    ).map((c) => c.code);
    expect(codes.sort()).toEqual(['I', 'I.1', 'VII', 'VII.4']);
  });
});
