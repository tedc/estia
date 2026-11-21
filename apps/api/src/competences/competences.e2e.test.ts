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

/** End of the second year: a level per axis from the model, issued by the principal. */
describe.skipIf(!HAS_TEST_DATABASE)('certification of competences, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let modelId: string;
  let certificateId: string;
  const levels = {
    languages: 'intermediate',
    mathematics: 'basic',
    science_technology: 'advanced',
    history_society: 'basic',
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h, { level: 2 });
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts from the default model, or refuses a broken one', async () => {
    modelId = await created(
      s.secretary.post('/competence-models', {
        name: 'Certificazione fine biennio',
        reference: 'DM 9/2010',
      }),
    );
    const [model] = (await s.teacher.client.get('/competence-models')).json();
    expect(model.definition.axes.map((a: { key: string }) => a.key)).toEqual([
      'languages',
      'mathematics',
      'science_technology',
      'history_society',
    ]);
    expect(
      error(
        await s.secretary.post('/competence-models', {
          name: 'Rotto',
          reference: 'Modello della scuola',
          definition: { ...model.definition, notReachedLevel: 'nessuno' },
        }),
      ),
    ).toEqual([400, 'model_invalid']);
  });

  it('is decided by the council chair with a motivation for «not reached», issued once', async () => {
    const record = (client: Client, extra: Record<string, unknown> = {}) =>
      client.post('/competence-certificates', {
        studentId: s.studentId,
        modelId,
        levels,
        decidedOn: '2027-06-12',
        ...extra,
      });
    expect(error(await record(s.teacher.client))).toEqual([403, 'council_chair_required']);
    // The council's decision: not the secretariat's (SEC-7).
    expect(error(await record(s.secretary))).toEqual([403, 'council_chair_required']);
    expect(
      error(await record(principal.client, { levels: { ...levels, mathematics: 'not_reached' } })),
    ).toEqual([400, 'motivation_required']);
    const id = await created(record(principal.client));
    certificateId = id;
    expect(
      (await s.parent.client.get(`/students/${s.studentId}/competence-certificates`)).json(),
    ).toEqual([]);
    expect(error(await s.secretary.post(`/competence-certificates/${id}/issue`, {}))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post(`/competence-certificates/${id}/issue`, {}));
    const [certificate] = (
      await s.parent.client.get(`/students/${s.studentId}/competence-certificates`)
    ).json();
    expect(certificate.axes[0]).toMatchObject({
      title: 'Asse dei linguaggi',
      levelLabel: 'Livello intermedio',
    });
    expect(error(await record(principal.client))).toEqual([409, 'already_exists']);
  });

  // TEST-1: who must be refused.
  it('keeps models and the annulment of a certificate to the administration', async () => {
    expect(
      error(
        await s.teacher.client.post('/competence-models', {
          name: 'Modello del docente',
          reference: 'DM 9/2010',
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await s.teacher.client.post(`/competence-certificates/${certificateId}/cancel`, {
          reason: 'Errore',
        }),
      ),
    ).toEqual([403, 'role_required']);
  });
});
