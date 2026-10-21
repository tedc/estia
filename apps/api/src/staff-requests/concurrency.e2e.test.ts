import { addDays, isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';

// A Thursday at least a week ahead: holidays are not retroactive.
let DAY = addDays(todayInItaly(), 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);

/** Requests that arrive at the same moment: the first of a school, the limits of a person. */
describe.skipIf(!HAS_TEST_DATABASE)('personnel desk under concurrent requests', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('files the first requests of a school without a titolario, all of them', async () => {
    const holiday = { kind: 'holiday', startsOn: DAY, endsOn: DAY };
    const answers = await Promise.all([
      s.teacher.client.post('/staff-requests', holiday),
      s.otherTeacher.client.post('/staff-requests', holiday),
    ]);
    expect(answers.map((a) => a.statusCode)).toEqual([201, 201]);
    const numbers = answers.map((a) => a.json().protocolSignature).sort();
    expect(numbers[0]).toMatch(/^0000001\//);
    expect(numbers[1]).toMatch(/^0000002\//);
  });
});
