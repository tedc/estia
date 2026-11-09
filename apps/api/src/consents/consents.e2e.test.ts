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

/** A form addressed to a class, answered by the family, counted by class, revocable. */
describe.skipIf(!HAS_TEST_DATABASE)('forms and consents, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let otherParent: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const form = (extra: Record<string, unknown> = {}) => ({
    kind: 'photo_release',
    title: 'Liberatoria per le foto di classe',
    body: 'Autorizzo la scuola a pubblicare foto di gruppo sul sito.',
    deadline: '2099-12-31',
    audience: { classGroupIds: [s.classId] },
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    ids.other = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-06-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.other,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    otherParent = await addMember(s, 'guardian', 'Papà Bruni');
    await created(
      s.secretary.post('/guardianships', {
        studentId: ids.other,
        userId: otherParent.userId,
        relationship: 'father',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is published to a class by its teachers, with a communication to answer', async () => {
    expect(error(await s.otherTeacher.client.post('/consent-forms', form()))).toEqual([
      403,
      'not_your_class',
    ]);
    const published = (await s.teacher.client.post('/consent-forms', form())).json();
    expect(published).toMatchObject({ requestCount: 2 });
    ids.form = published.id;
    const [notice] = (await s.parent.client.get('/me/communications')).json();
    expect(notice).toMatchObject({
      title: 'Liberatoria per le foto di classe',
      consentFormId: ids.form,
    });
  });

  it('is answered once by a guardian, then revoked and answered again', async () => {
    const [request] = (await s.parent.client.get('/me/consent-requests')).json();
    expect(request).toMatchObject({ studentId: s.studentId, answer: null, canAnswer: true });
    ids.request = request.requestId;
    expect(
      error(
        await otherParent.client.post(`/consent-requests/${ids.request}/answer`, {
          answer: 'accepted',
        }),
      ),
    ).toEqual([404, 'consent_request_not_found']);
    ids.response = await created(
      s.parent.client.post(`/consent-requests/${ids.request}/answer`, { answer: 'accepted' }),
    );
    expect(
      error(
        await s.parent.client.post(`/consent-requests/${ids.request}/answer`, {
          answer: 'refused',
        }),
      ),
    ).toEqual([422, 'already_answered']);
    await created(
      s.parent.client.post(`/consent-responses/${ids.response}/revoke`, {
        reason: 'ci ho ripensato',
      }),
    );
    await created(
      s.parent.client.post(`/consent-requests/${ids.request}/answer`, { answer: 'refused' }),
    );
  });

  it('shows the status by class to the teachers, not to the families', async () => {
    const status = (await s.teacher.client.get(`/consent-forms/${ids.form}/status`)).json();
    expect(status.byClass).toEqual([
      { classGroupId: s.classId, className: '4ª B', total: 2, accepted: 0, refused: 1, pending: 1 },
    ]);
    expect(
      status.students.map((x: { familyName: string; answer: string | null }) => [
        x.familyName,
        x.answer,
      ]),
    ).toEqual([
      ['Bruni', null],
      ['Verdi', 'refused'],
    ]);
    expect(error(await s.parent.client.get(`/consent-forms/${ids.form}/status`))).toEqual([
      403,
      'not_your_form',
    ]);
  });

  it('lists the forms and the answers of one student for the office (WEBAPI-17)', async () => {
    const forms = (await s.secretary.get('/consent-forms')).json();
    expect(forms).toEqual([
      expect.objectContaining({ id: ids.form, total: 2, accepted: 0, refused: 1, pending: 1 }),
    ]);
    // A teacher sees the forms they wrote, another teacher none, a family is refused.
    expect((await s.teacher.client.get('/consent-forms')).json()).toHaveLength(1);
    expect((await s.otherTeacher.client.get('/consent-forms')).json()).toEqual([]);
    expect(error(await s.parent.client.get('/consent-forms'))).toEqual([403, 'role_required']);

    const path = `/students/${s.studentId}/consent-requests`;
    expect((await s.secretary.get(path)).json()).toEqual([
      {
        requestId: ids.request,
        form: expect.objectContaining({ id: ids.form, title: 'Liberatoria per le foto di classe' }),
        answer: 'refused',
        responseId: expect.any(String),
        respondentRole: 'guardian',
        respondedByName: 'Mamma Verdi',
        respondedAt: expect.any(String),
        paperAnswer: null,
      },
    ]);
    expect((await s.secretary.get(`/students/${ids.other}/consent-requests`)).json()).toEqual([
      expect.objectContaining({ answer: null, respondedByName: null }),
    ]);
    expect(error(await s.teacher.client.get(path))).toEqual([403, 'role_required']);
    expect(error(await s.parent.client.get(path))).toEqual([403, 'role_required']);
  });

  it('takes a new version, withdrawing the old one', async () => {
    const next = (
      await s.teacher.client.post(
        '/consent-forms',
        form({
          previousFormId: ids.form,
          body: 'Testo aggiornato: solo foto senza volti riconoscibili.',
        }),
      )
    ).json();
    const status = (await s.secretary.get(`/consent-forms/${next.id}/status`)).json();
    expect(status.form).toMatchObject({ version: 2, previousFormId: ids.form });
    const old = (await s.secretary.get(`/consent-forms/${ids.form}/status`)).json();
    expect(old.form.cancellation).toMatchObject({ reason: 'Sostituito dalla versione 2' });
    expect(
      error(
        await otherParent.client.post(
          `/consent-requests/${(await otherRequest(ids.form as string)) as string}/answer`,
          { answer: 'accepted' },
        ),
      ),
    ).toEqual([422, 'form_withdrawn']);
  });

  it('shows a teacher the classes they teach only, and lets nobody replace another’s form', async () => {
    const fifth = await created(
      s.secretary.post('/students', {
        givenName: 'Sara',
        familyName: 'Monti',
        birthDate: '2009-02-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: fifth,
        classGroupId: s.otherClassId,
        startsOn: '2026-09-15',
      }),
    );
    const schoolWide = await created(
      s.secretary.post(
        '/consent-forms',
        form({ audience: { classGroupIds: [s.classId, s.otherClassId] } }),
      ),
    );
    const status = (await s.teacher.client.get(`/consent-forms/${schoolWide}/status`)).json();
    expect(status.byClass.map((c: { className: string }) => c.className)).toEqual(['4ª B']);
    expect(status.students.map((x: { familyName: string }) => x.familyName)).not.toContain('Monti');
    const all = (await s.secretary.get(`/consent-forms/${schoolWide}/status`)).json();
    expect(all.students.map((x: { familyName: string }) => x.familyName)).toContain('Monti');
    // A teacher of one class may not withdraw the office's form by publishing a "new version".
    expect(
      error(await s.teacher.client.post('/consent-forms', form({ previousFormId: schoolWide }))),
    ).toEqual([403, 'not_your_form']);
    const still = (await s.secretary.get(`/consent-forms/${schoolWide}/status`)).json();
    expect(still.form.cancellation).toBeNull();
  });

  async function otherRequest(formId: string) {
    const mine = (await otherParent.client.get('/me/consent-requests')).json();
    return mine.find((r: { form: { id: string } }) => r.form.id === formId)?.requestId;
  }

  it('waits for both parents when the form needs every guardian (CON-1)', async () => {
    const father = await addMember(s, 'guardian', 'Papà Verdi');
    await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    const joint = async (title: string) => {
      const id = await created(
        s.secretary.post(
          '/consent-forms',
          form({
            title,
            audience: { studentIds: [s.studentId] },
            allGuardians: true,
            notify: false,
          }),
        ),
      );
      const request = (await s.parent.client.get('/me/consent-requests'))
        .json()
        .find((r: { form: { id: string } }) => r.form.id === id);
      return { id, requestId: request.requestId as string };
    };
    const mine = async (client: Client, formId: string) =>
      (await client.get('/me/consent-requests'))
        .json()
        .find((r: { form: { id: string } }) => r.form.id === formId);
    const answer = (client: Client, requestId: string, value: string) =>
      client.post(`/consent-requests/${requestId}/answer`, { answer: value });

    // One parent accepts: the request stays pending until the other does too.
    const trip = await joint('Viaggio di istruzione all’estero');
    await created(answer(s.parent.client, trip.requestId, 'accepted'));
    expect(await mine(s.parent.client, trip.id)).toMatchObject({
      answer: null,
      myAnswer: 'accepted',
      canAnswer: false,
    });
    expect(error(await answer(s.parent.client, trip.requestId, 'accepted'))).toEqual([
      422,
      'already_answered',
    ]);
    const pending = (await s.secretary.get(`/consent-forms/${trip.id}/status`)).json();
    expect(pending.students[0]).toMatchObject({ answer: null });
    expect(await mine(father.client, trip.id)).toMatchObject({ canAnswer: true, myAnswer: null });
    await created(answer(father.client, trip.requestId, 'accepted'));
    const accepted = await mine(father.client, trip.id);
    expect(accepted).toMatchObject({ answer: 'accepted' });

    // Withdrawn by one parent: both answer again.
    await created(
      s.parent.client.post(`/consent-responses/${accepted.responseId}/revoke`, {
        reason: 'Ci abbiamo ripensato',
      }),
    );
    expect(await mine(father.client, trip.id)).toMatchObject({
      answer: null,
      myAnswer: null,
      canAnswer: true,
    });

    // A refusal of one parent decides at once.
    const surgery = await joint('Attività con rischio');
    await created(answer(father.client, surgery.requestId, 'refused'));
    expect(await mine(s.parent.client, surgery.id)).toMatchObject({
      answer: 'refused',
      canAnswer: false,
    });
    expect(error(await answer(s.parent.client, surgery.requestId, 'accepted'))).toEqual([
      422,
      'already_answered',
    ]);
  });

  // TEST-1: who must be refused.
  it('refuses withdrawing another’s form, revoking another family’s answer, and shows nothing to an excluded guardian', async () => {
    const office = (
      await s.secretary.post(
        '/consent-forms',
        form({ title: 'Uscita sul territorio', notify: false }),
      )
    ).json();
    expect(
      error(
        await s.teacher.client.post(`/consent-forms/${office.id}/withdraw`, { reason: 'errore' }),
      ),
    ).toEqual([403, 'not_your_form']);
    const request = (await s.parent.client.get('/me/consent-requests'))
      .json()
      .find((r: { form: { id: string } }) => r.form.id === office.id);
    const response = await created(
      s.parent.client.post(`/consent-requests/${request.requestId}/answer`, { answer: 'accepted' }),
    );
    expect(
      error(
        await otherParent.client.post(`/consent-responses/${response}/revoke`, {
          reason: 'Non sono d’accordo',
        }),
      ),
    ).toEqual([404, 'consent_response_not_found']);
    const excluded = await addMember(s, 'guardian', 'Tutore Escluso');
    const guardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: excluded.userId,
        relationship: 'legal_guardian',
      }),
    );
    await created(
      s.secretary.post(`/guardianships/${guardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    expect((await excluded.client.get('/me/consent-requests')).json()).toEqual([]);
  });
});
