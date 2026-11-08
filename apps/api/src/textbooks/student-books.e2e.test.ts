import { memberships } from '@registro/db';
import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  as,
  HAS_TEST_DATABASE,
  type Harness,
  identitySession,
  startHarness,
} from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

/**
 * TXT-2: the books of the class for the student and the family, with the digital link and the
 * activation code only they see; the school chooses whether recommended books and codes show.
 */
describe.skipIf(!HAS_TEST_DATABASE)('the books of a student, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let giulia: Client;
  const ids = { required: '', recommended: '' };
  const book = (extra: Record<string, unknown> = {}) => ({
    schoolYearId: s.yearId,
    level: 4,
    section: 'B',
    subjectId: s.subjectId,
    kind: 'new_adoption',
    isbn: '978-88-08-18227-2',
    title: 'Arte nel tempo, vol. 2',
    authors: 'Autori Vari',
    publisher: 'Editore di prova',
    priceCents: 3250,
    ...extra,
  });
  const decision = {
    status: 'approved',
    decidedOn: '2027-05-15',
    reference: 'Delibera n. 12 del 15/05/2027',
  };
  const codePath = (adoption: string) =>
    `/students/${s.studentId}/textbooks/${adoption}/activation-code`;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    const account = await addMember(s, 'student', 'Giulia Verdi');
    await created(s.secretary.post(`/students/${s.studentId}/account`, { email: account.email }));
    giulia = account.client;
    ids.required = await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book({ digitalUrl: 'https://editore.example/arte-nel-tempo' }),
      ),
    );
    ids.recommended = await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book({ isbn: '0-306-40615-2', title: 'Atlante', required: false, priceCents: 1200 }),
      ),
    );
    for (const id of [ids.required, ids.recommended])
      await created(principal.client.post(`/textbook-adoptions/${id}/decide`, decision));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('checks the digital link and lets the subject teacher change it after the decision', async () => {
    expect(
      error(
        await s.teacher.client.post(
          '/textbook-adoptions',
          book({ isbn: '978-0-13-110362-7', digitalUrl: 'http://editore.example/x' }),
        ),
      ),
    ).toEqual([400, 'invalid_digital_link']);
    expect(
      error(
        await s.otherTeacher.client.post(`/textbook-adoptions/${ids.recommended}/digital-link`, {
          digitalUrl: 'https://piattaforma.example/atlante',
        }),
      ),
    ).toEqual([403, 'not_your_subject']);
    expect(
      error(
        await s.parent.client.post(`/textbook-adoptions/${ids.recommended}/digital-link`, {
          digitalUrl: 'https://piattaforma.example/atlante',
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      s.teacher.client.post(`/textbook-adoptions/${ids.recommended}/digital-link`, {
        digitalUrl: 'https://piattaforma.example/atlante',
      }),
    );
    const list = (await s.teacher.client.get(`/classes/${s.classId}/textbooks`)).json();
    expect(list.books.map((b: { digitalUrl: string }) => b.digitalUrl).sort()).toEqual([
      'https://editore.example/arte-nel-tempo',
      'https://piattaforma.example/atlante',
    ]);
  });

  it('shows the student and the family the list with both totals', async () => {
    for (const client of [giulia, s.parent.client]) {
      const list = (await client.get(`/students/${s.studentId}/textbooks`)).json();
      expect(list).toMatchObject({
        classGroupId: s.classId,
        totalCents: 3250,
        recommendedTotalCents: 1200,
        unpricedBooks: 0,
        canSaveCodes: true,
      });
      expect(list.books).toHaveLength(2);
    }
  });

  it('keeps the activation code for the student and the family only', async () => {
    await created(giulia.post(codePath(ids.required), { code: ' AB12-CD34 ' }));
    const mine = (await s.parent.client.get(`/students/${s.studentId}/textbooks`)).json();
    expect(mine.books.find((b: { id: string }) => b.id === ids.required).activationCode).toBe(
      'AB12-CD34',
    );
    // The teacher sees the books, never the code, and may not write it.
    const theirs = (await s.teacher.client.get(`/students/${s.studentId}/textbooks`)).json();
    expect(theirs.canSaveCodes).toBe(false);
    expect(theirs.books.every((b: { activationCode: unknown }) => b.activationCode === null)).toBe(
      true,
    );
    expect(error(await s.teacher.client.post(codePath(ids.required), { code: 'X' }))).toEqual([
      403,
      'activation_code_family_only',
    ]);
    expect(error(await s.otherTeacher.client.get(`/students/${s.studentId}/textbooks`))).toEqual([
      403,
      'not_your_student',
    ]);
    // The family changes it, then removes it.
    await created(s.parent.client.post(codePath(ids.required), { code: 'EF56' }));
    await created(s.parent.client.post(codePath(ids.required), { code: null }));
    const after = (await giulia.get(`/students/${s.studentId}/textbooks`)).json();
    expect(after.books.every((b: { activationCode: unknown }) => b.activationCode === null)).toBe(
      true,
    );
  });

  it('refuses a code for a book outside the list', async () => {
    const proposed = await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book({ isbn: '978-0-13-110362-7', title: 'Quaderno' }),
      ),
    );
    expect(error(await giulia.post(codePath(proposed), { code: 'AB12' }))).toEqual([
      404,
      'book_not_in_list',
    ]);
  });

  it('treats a teacher of the class who is also a parent as the family', async () => {
    // The teacher of 4ª B is also Giulia's father, signed in with SPID to act as one.
    await s.h.owner.db.insert(memberships).values({
      id: newId('membership'),
      schoolId: s.schoolId,
      userId: s.teacher.userId,
      role: 'guardian',
    });
    await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: s.teacher.userId,
        relationship: 'father',
      }),
    );
    const father = as(h, await identitySession(h, s.teacher.userId, 'spid'), s.schoolId);
    const list = (await father.get(`/students/${s.studentId}/textbooks`)).json();
    expect(list).toMatchObject({ canSaveCodes: true });
    await created(father.post(codePath(ids.recommended), { code: 'PAPA-01' }));
    const again = (await father.get(`/students/${s.studentId}/textbooks`)).json();
    expect(again.books.find((b: { id: string }) => b.id === ids.recommended).activationCode).toBe(
      'PAPA-01',
    );
    await created(father.post(codePath(ids.recommended), { code: null }));
    // With the password the same person acts only as a teacher: no codes.
    const asTeacher = (await s.teacher.client.get(`/students/${s.studentId}/textbooks`)).json();
    expect(asTeacher.canSaveCodes).toBe(false);
  });

  it('follows the school: only required books, no codes', async () => {
    // A code kept before the school turns the codes off.
    await created(giulia.post(codePath(ids.required), { code: 'KEEP-01' }));
    const settings = { familiesSeeRecommended: false, activationCodes: false };
    expect(error(await s.teacher.client.post('/school/textbook-list-settings', settings))).toEqual([
      403,
      'role_required',
    ]);
    expect((await s.teacher.client.get('/school/textbook-list-settings')).json()).toEqual({
      familiesSeeRecommended: true,
      activationCodes: true,
    });
    await created(principal.client.post('/school/textbook-list-settings', settings));
    const list = (await s.parent.client.get(`/students/${s.studentId}/textbooks`)).json();
    expect(list.books.map((b: { id: string }) => b.id)).toEqual([ids.required]);
    expect(list).toMatchObject({ recommendedTotalCents: 0, canSaveCodes: false });
    const cls = (await s.parent.client.get(`/classes/${s.classId}/textbooks`)).json();
    expect(cls.books.map((b: { id: string }) => b.id)).toEqual([ids.required]);
    // The teachers still see the whole list of the class.
    const staff = (await s.teacher.client.get(`/classes/${s.classId}/textbooks`)).json();
    expect(staff.books).toHaveLength(2);
    expect(error(await giulia.post(codePath(ids.required), { code: 'AB12' }))).toEqual([
      403,
      'activation_codes_off',
    ]);
    // Who kept a code may still remove it: it is gone once the codes are back on.
    await created(giulia.post(codePath(ids.required), { code: null }));
    await created(
      principal.client.post('/school/textbook-list-settings', {
        familiesSeeRecommended: false,
        activationCodes: true,
      }),
    );
    const back = (await giulia.get(`/students/${s.studentId}/textbooks`)).json();
    expect(back.books.find((b: { id: string }) => b.id === ids.required).activationCode).toBeNull();
  });
});
