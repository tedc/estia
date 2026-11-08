import { auditLog } from '@registro/db';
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

const codeOf = (schoolId: string) => `TEST${schoolId.slice(-8)}`;

/**
 * ORG-2: the public organigram in Amministrazione trasparente, read without signing in: names and
 * assignments only, of the kinds the presidenza chooses, in the section it chooses.
 */
describe.skipIf(!HAS_TEST_DATABASE)('public organigram, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };

  const page = async () =>
    (
      await h.app.inject({
        method: 'GET',
        url: `/public/schools/${codeOf(s.schoolId)}/transparency`,
      })
    ).json();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    await addMember(s, 'dsga', 'Dsga Gialli');
    const base = { schoolYearId: s.yearId, startsOn: '2026-09-01' };
    await created(
      principal.client.post('/staff-assignments', {
        ...base,
        userId: s.otherTeacher.userId,
        kind: 'strategic_function',
        title: 'Area 2 – Inclusione',
      }),
    );
    await created(
      principal.client.post('/staff-assignments', {
        ...base,
        userId: s.teacher.userId,
        kind: 'pcto_tutor',
        title: 'Tutor PCTO',
        classGroupId: s.classId,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('publishes nothing until the presidenza turns it on', async () => {
    const settings = (await s.teacher.client.get('/school/public-organigram-settings')).json();
    expect(settings).toEqual({
      published: false,
      leadership: true,
      kinds: [
        'deputy',
        'site_head',
        'strategic_function',
        'referent',
        'digital_animator',
        'safety',
      ],
      sectionSlug: 'organizzazione/articolazione-uffici',
    });
    expect((await page()).organigram).toBeNull();
  });

  it('lets only the presidenza choose, recorded in the audit log', async () => {
    const choice = {
      published: true,
      leadership: true,
      kinds: ['strategic_function'],
      sectionSlug: 'organizzazione/articolazione-uffici',
    };
    expect(
      error(await s.teacher.client.post('/school/public-organigram-settings', choice)),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await principal.client.post('/school/public-organigram-settings', {
          ...choice,
          sectionSlug: 'Organizzazione!',
        }),
      ),
    ).toEqual([400, 'validation_failed']);
    await created(principal.client.post('/school/public-organigram-settings', choice));
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, s.schoolId),
          eq(auditLog.action, 'school.public_organigram_settings'),
        ),
      );
    expect(audit.at(-1)?.details).toMatchObject({ published: true });
  });

  it('shows names and the chosen assignments without signing in, nothing more', async () => {
    const { organigram } = await page();
    expect(organigram).toMatchObject({
      sectionSlug: 'organizzazione/articolazione-uffici',
      leadership: [
        { displayName: 'Dirigente Neri', role: 'principal' },
        { displayName: 'Dsga Gialli', role: 'dsga' },
      ],
      assignments: [{ kind: 'strategic_function', title: 'Area 2 – Inclusione' }],
    });
    expect(Object.keys(organigram.leadership[0]).sort()).toEqual(['displayName', 'role']);
    expect(Object.keys(organigram.assignments[0]).sort()).toEqual([
      'campusName',
      'className',
      'displayName',
      'kind',
      'title',
    ]);
    // No ids, no addresses, no dates.
    expect(JSON.stringify(organigram)).not.toMatch(/usr_|@|2026-09-01/);
  });

  it('follows a new choice of kinds, leadership and section', async () => {
    await created(
      principal.client.post('/school/public-organigram-settings', {
        published: true,
        leadership: false,
        kinds: ['pcto_tutor'],
        sectionSlug: 'organizzazione',
      }),
    );
    const { organigram } = await page();
    expect(organigram.sectionSlug).toBe('organizzazione');
    expect(organigram.leadership).toEqual([]);
    expect(organigram.assignments.map((a: { title: string }) => a.title)).toEqual(['Tutor PCTO']);
  });
});
