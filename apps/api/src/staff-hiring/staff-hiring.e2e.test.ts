import {
  createDatabase,
  type DatabaseHandle,
  hiringConvocations,
  memberships,
  notificationOutbox,
  teachings,
} from '@registro/db';
import { addDays, newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';
import { convocationMail, deliverConvocations } from '../worker/convocations';
import type { MailMessage } from '../worker/smtp';

/** A codice fiscale of the right shape, different at every run (users.tax_code is unique). */
function taxCode(): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const pick = () => letters[Math.floor(Math.random() * letters.length)];
  return `${Array.from({ length: 6 }, pick).join('')}85M41H501${pick()}`;
}

const START = addDays(todayInItaly(), 3);
const END = addDays(todayInItaly(), 40);

/** Graduatorie d'istituto, convocations and the hiring they end in (PERS-9). */
describe.skipIf(!HAS_TEST_DATABASE)("graduatorie d'istituto and convocations, end to end", () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let app: DatabaseHandle;
  const people = Array.from({ length: 4 }, (_, i) => ({
    taxCode: taxCode(),
    email: `${newId('user')}@example.test`,
    familyName: ['Neri', 'Gialli', 'Blu', 'Rosa'][i] as string,
  }));
  const file = (rows: typeof people, ranking = 'A-12') =>
    [
      'graduatoria;fascia;posizione;punteggio;cognome;nome;codice_fiscale;email',
      ...rows.map(
        (p, i) =>
          `${ranking};${i < 2 ? 1 : 2};${(i % 2) + 1};${40 - i},5;${p.familyName};Anna;${p.taxCode};${p.email}`,
      ),
    ].join('\n');

  beforeAll(async () => {
    h = await startHarness();
    app = createDatabase(APP_URL as string);
    s = await setUpSchool(h);
    other = await setUpSchool(h);
  });

  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  it('imports a ranking with a preview, all or nothing, a new file replacing the old one', async () => {
    const preview = (
      await s.secretary.post('/hiring-rankings/preview', { csv: file(people) })
    ).json();
    expect(preview).toMatchObject({
      missingColumns: [],
      rows: 4,
      valid: 4,
      errors: [],
      rankings: [{ ranking: 'A-12', entries: 4, replaces: 0 }],
    });
    const wrong = `${file(people)}\nA-12;1;1;;Doppio;Anna;${taxCode()};x@example.test`;
    expect(error(await s.secretary.post('/hiring-rankings/import', { csv: wrong }))).toEqual([
      422,
      'import_has_errors',
    ]);
    expect(
      (await s.secretary.post('/hiring-rankings/import', { csv: file(people) })).json(),
    ).toEqual({ created: 4, replaced: 0, rankings: ['A-12'] });
    expect(
      (await s.secretary.post('/hiring-rankings/import', { csv: file(people) })).json(),
    ).toEqual({ created: 4, replaced: 4, rankings: ['A-12'] });
    expect((await s.secretary.get('/hiring-rankings')).json()).toMatchObject([
      { ranking: 'A-12', entries: 4 },
    ]);
    const entries = (await s.secretary.get('/hiring-ranking-entries?ranking=a12')).json();
    expect(entries.map((e: { familyName: string }) => e.familyName)).toEqual([
      'Neri',
      'Gialli',
      'Blu',
      'Rosa',
    ]);
    expect(entries[0].score).toBe(40.5);
    // Another school sees nothing; a teacher may not read the rankings.
    expect((await other.secretary.get('/hiring-rankings')).json()).toEqual([]);
    expect(error(await s.teacher.client.get('/hiring-rankings'))).toEqual([403, 'role_required']);
  });

  it('convokes in order, records a refusal, then hires who accepts', async () => {
    const post = await created(
      s.secretary.post('/hiring-posts', {
        ranking: 'A-12',
        role: 'teacher',
        weeklyMinutes: 1080,
        startsOn: START,
        endsOn: END,
        reason: 'Sostituzione della prof.ssa in malattia',
        classes: [{ classGroupId: s.classId, subjectId: s.subjectId }],
      }),
    );
    expect(
      error(
        await s.secretary.post('/hiring-posts', {
          ranking: 'B-99',
          role: 'teacher',
          weeklyMinutes: 1080,
          startsOn: START,
          endsOn: END,
          reason: 'Graduatoria che non c’è',
        }),
      ),
    ).toEqual([422, 'ranking_empty']);

    // The school's default: one at a time, 24 hours.
    const first = (await s.secretary.post(`/hiring-posts/${post}/convoke`, {})).json();
    expect(first.ids).toHaveLength(1);
    const refused = first.ids[0];
    expect(
      (
        await s.secretary.post(`/hiring-convocations/${refused}/answer`, { answer: 'refused' })
      ).json(),
    ).toMatchObject({ userId: null });
    expect(
      error(
        await s.secretary.post(`/hiring-convocations/${refused}/answer`, { answer: 'accepted' }),
      ),
    ).toEqual([409, 'already_answered']);

    const second = (await s.secretary.post(`/hiring-posts/${post}/convoke`, { count: 2 })).json();
    expect(second.ids).toHaveLength(2);
    const [accepting, late] = second.ids;
    const hired = (
      await s.secretary.post(`/hiring-convocations/${accepting}/answer`, {
        answer: 'accepted',
        note: 'Accettata per email',
      })
    ).json();
    expect(hired).toMatchObject({ invited: true, teachings: 1 });
    expect(hired.protocolSignature).toMatch(/^\d{7}\/\d{4}$/);
    expect(
      error(await s.secretary.post(`/hiring-convocations/${late}/answer`, { answer: 'accepted' })),
    ).toEqual([422, 'post_filled']);
    expect(error(await s.secretary.post(`/hiring-posts/${post}/convoke`, {}))).toEqual([
      422,
      'post_filled',
    ]);

    const posts = (await s.secretary.get('/hiring-posts')).json();
    const mine = posts.find((p: { id: string }) => p.id === post);
    expect(mine.status).toBe('filled');
    expect(mine.convocations.map((c: { displayName: string }) => c.displayName)).toEqual([
      'Anna Neri',
      'Anna Gialli',
      'Anna Blu',
    ]);
    expect(mine.convocations.map((c: { state: string }) => c.state)).toEqual([
      'refused',
      'accepted',
      'pending',
    ]);

    // The contract in the personal file, the invitation, the cattedra.
    const record = (await s.secretary.get(`/staff-records/${hired.userId}`)).json();
    expect(record.contracts[0]).toMatchObject({
      employmentKind: 'short_term',
      competitionClass: 'A-12',
      serviceStartOn: START,
      serviceEndOn: END,
      weeklyMinutes: 1080,
    });
    const [invitation] = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(eq(notificationOutbox.userId, hired.userId), eq(notificationOutbox.kind, 'invitation')),
      );
    expect(invitation).toMatchObject({ channel: 'email', status: 'pending' });
    const [teaching] = await h.owner.db
      .select()
      .from(teachings)
      .where(eq(teachings.teacherId, hired.userId));
    expect(teaching).toMatchObject({ classGroupId: s.classId, startsOn: START, endsOn: END });
  });

  it('skips who refused this year and who already works here, unless the school says so', async () => {
    const post = await created(
      s.secretary.post('/hiring-posts', {
        ranking: 'A-12',
        role: 'teacher',
        weeklyMinutes: 360,
        startsOn: START,
        endsOn: addDays(START, 10),
        reason: 'Spezzone',
      }),
    );
    // Neri refused, Gialli was hired on those days: Blu is the next one.
    const next = (await s.secretary.post(`/hiring-posts/${post}/convoke`, { count: 5 })).json();
    expect(next.ids).toHaveLength(2);
    const presidenza = await addMember(s, 'principal', 'Dirigente Neri');
    await created(
      presidenza.client.post('/school/hiring-settings', {
        convokeCount: 5,
        responseHours: 48,
        excludeRefusals: false,
        offerToEmployed: true,
        contactNote: '',
      }),
    );
    const again = (await s.secretary.post(`/hiring-posts/${post}/convoke`, {})).json();
    expect(again.ids).toHaveLength(2);
    expect(error(await s.secretary.post(`/hiring-posts/${post}/convoke`, {}))).toEqual([
      422,
      'no_candidates',
    ]);
    // A convocation not answered is withdrawn with a reason; then it takes no answer.
    await created(
      s.secretary.post(`/hiring-convocations/${again.ids[0]}/withdraw`, {
        reason: 'Indirizzo errato',
      }),
    );
    expect(
      error(
        await s.secretary.post(`/hiring-convocations/${again.ids[0]}/answer`, {
          answer: 'refused',
        }),
      ),
    ).toEqual([422, 'convocation_withdrawn']);
    await created(
      s.secretary.post(`/hiring-posts/${post}/cancel`, { reason: 'Rientro anticipato' }),
    );
    expect(error(await s.secretary.post(`/hiring-posts/${post}/convoke`, {}))).toEqual([
      422,
      'post_closed',
    ]);
  });

  it('sends the e-mails of the convocations once, without the reason of the post', async () => {
    const sent: MailMessage[] = [];
    const report = await deliverConvocations(app.db, async (m) => void sent.push(m), {
      onlySchools: [s.schoolId],
    });
    expect(report.sent).toBeGreaterThan(0);
    expect(sent.every((m) => !m.text.includes('malattia'))).toBe(true);
    expect(sent.map((m) => m.to)).toContain(people[0]?.email);
    // The withdrawn one is not sent; nothing goes twice.
    expect(
      (
        await deliverConvocations(app.db, async (m) => void sent.push(m), {
          onlySchools: [s.schoolId],
        })
      ).sent,
    ).toBe(0);
    const rows = await h.owner.db
      .select()
      .from(hiringConvocations)
      .where(eq(hiringConvocations.schoolId, s.schoolId));
    expect(rows.filter((r) => r.cancelledAt).every((r) => r.mailStatus === 'pending')).toBe(true);
  });

  it('does not convoke again for a post who was convoked before a new import of the ranking', async () => {
    const post = await created(
      s.secretary.post('/hiring-posts', {
        ranking: 'A-12',
        role: 'teacher',
        weeklyMinutes: 360,
        startsOn: START,
        endsOn: addDays(START, 5),
        reason: 'Spezzone breve',
      }),
    );
    // The school now convokes everyone it can, nobody skipped: one at a time here.
    await s.secretary.post(`/hiring-posts/${post}/convoke`, { count: 1 });
    await s.secretary.post('/hiring-rankings/import', { csv: file(people) });
    await s.secretary.post(`/hiring-posts/${post}/convoke`, { count: 1 });
    const mine = (await s.secretary.get('/hiring-posts'))
      .json()
      .find((p: { id: string }) => p.id === post);
    expect(mine.convocations.map((c: { displayName: string }) => c.displayName)).toEqual([
      'Anna Neri',
      'Anna Gialli',
    ]);
  });

  it('widens an expired role of a substitute who comes back, so they can sign in', async () => {
    const [gialli] = await h.owner.db
      .select()
      .from(hiringConvocations)
      .where(
        and(eq(hiringConvocations.schoolId, s.schoolId), eq(hiringConvocations.answer, 'accepted')),
      );
    const userId = gialli?.userId as string;
    // Her last supplenza here ended last school year.
    await h.owner.db
      .update(memberships)
      .set({ startsOn: '2025-09-01', endsOn: '2026-06-30' })
      .where(and(eq(memberships.userId, userId), eq(memberships.role, 'teacher')));
    const from = addDays(END, 10);
    const to = addDays(END, 30);
    const post = await created(
      s.secretary.post('/hiring-posts', {
        ranking: 'A-12',
        role: 'teacher',
        weeklyMinutes: 360,
        startsOn: from,
        endsOn: to,
        reason: 'Nuova supplenza',
      }),
    );
    await s.secretary.post(`/hiring-posts/${post}/convoke`, { count: 5 });
    const mine = (await s.secretary.get('/hiring-posts'))
      .json()
      .find((p: { id: string }) => p.id === post);
    const again = mine.convocations.find(
      (c: { displayName: string }) => c.displayName === 'Anna Gialli',
    );
    const hired = (
      await s.secretary.post(`/hiring-convocations/${again.id}/answer`, { answer: 'accepted' })
    ).json();
    expect(hired).toMatchObject({ userId });
    const [member] = await h.owner.db
      .select()
      .from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.role, 'teacher')));
    expect(member).toMatchObject({ startsOn: '2025-09-01', endsOn: to });
  });
});

describe('the e-mail of a convocation', () => {
  it('says the post and the deadline in Italian time, and how to answer', () => {
    const mail = convocationMail({
      schoolName: 'IIS Leonardo',
      displayName: 'Anna Neri',
      ranking: 'A-12',
      band: 1,
      position: 3,
      weeklyMinutes: 540,
      startsOn: '2026-11-10',
      endsOn: '2026-12-20',
      employmentKind: 'short_term',
      respondBy: new Date('2026-11-09T09:00:00Z'),
      contactNote: 'Rispondere a supplenze@example.test',
    });
    expect(mail.subject).toBe('Convocazione per una supplenza: IIS Leonardo');
    expect(mail.text).toContain('fascia 1, posizione 3');
    expect(mail.text).toContain('9 ore settimanali');
    expect(mail.text).toContain('dal 10/11/2026 al 20/12/2026');
    expect(mail.text).toContain('entro le 10:00 del 09/11/2026');
    expect(mail.text).toContain('Rispondere a supplenze@example.test');
  });
});
