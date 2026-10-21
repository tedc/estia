import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { type SchoolFixture, setUpSchool } from '../../test/school';

/** Every log line is JSON with the request id, and personal data never reaches the log. */
describe.skipIf(!HAS_TEST_DATABASE)('structured logs, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const lines: string[] = [];

  beforeAll(async () => {
    h = await startHarness({ logLevel: 'debug', logSink: (line) => lines.push(line) });
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('logs one JSON line per request, by route pattern, with the request id', async () => {
    lines.length = 0;
    const response = await s.secretary.get(`/students/${s.studentId}/enrollments?x=Giulia`);
    const records = lines.map((line) => JSON.parse(line));
    const request = records.find(
      (r) => r.msg === 'request' && r.requestId === response.headers['x-request-id'],
    );
    expect(request).toMatchObject({
      level: 'info',
      method: 'GET',
      route: '/students/:id/enrollments',
      status: 200,
    });
    expect(lines.join('\n')).not.toContain(s.studentId);
  });

  it('keeps bodies, emails and names out of the log, also when a request fails', async () => {
    lines.length = 0;
    const email = 'mario.rossi.segreto@example.test';
    await s.secretary.post('/members', {
      email,
      displayName: 'Mario Rossi Segreto',
      role: 'teacher',
      password: 'una-password-lunga-abbastanza',
    });
    // The same email again with another codice fiscale: refused, with the data in the error.
    await s.secretary.post('/members', {
      email,
      displayName: 'Mario Rossi Segreto',
      role: 'guardian',
      taxCode: 'RSSMRA80A01H501U',
    });
    await s.secretary.post('/students', {
      givenName: 'Giulia',
      familyName: 'Verdi',
      birthDate: 'x',
    });
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(() => JSON.parse(line)).not.toThrow();
    const all = lines.join('\n');
    for (const secret of [email, 'Mario Rossi Segreto', 'Verdi', 'RSSMRA80A01H501U', 'password'])
      expect(all).not.toContain(secret);
  });
});
