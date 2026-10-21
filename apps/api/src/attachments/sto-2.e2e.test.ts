import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { error, type SchoolFixture, setUpSchool } from '../../test/school';

// The EICAR test string (a harmless file every antivirus recognises), inside a file that is a PDF
// for the type check: only the antivirus can refuse it.
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
const INFECTED_PDF = Buffer.from(`%PDF-1.7\n${EICAR}\n%%EOF\n`);
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');

// TASK STO-2: togli lo skip e fallo passare.
// Every upload goes through an antivirus before it is stored, behind an interface with drivers like
// `src/storage/storage.ts`: `clamav` (clamd over a socket, configured with new variables validated
// at start-up) and a `fake` one for development and tests that recognises the EICAR string. An
// infected file is refused with a stable code and never stored; the refusal goes in the audit log
// without the file name.
describe.skip('antivirus on attachments (STO-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let communication: string;
  const upload = (body: Buffer) =>
    s.teacher.client.postBytes(
      `/attachments?ownerKind=communication&ownerId=${communication}&filename=programma.pdf`,
      body,
    );

  beforeAll(async () => {
    h = await startHarness({ env: { ANTIVIRUS_DRIVER: 'fake' } });
    s = await setUpSchool(h);
    communication = (
      await s.teacher.client.post('/communications', {
        title: 'Uscita al museo',
        body: 'In allegato il programma.',
        audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
      })
    ).json().id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses the EICAR test file with a stable code, and keeps a clean one', async () => {
    expect(error(await upload(INFECTED_PDF))).toEqual([422, 'file_infected']);
    const list = (
      await s.teacher.client.get(`/attachments?ownerKind=communication&ownerId=${communication}`)
    ).json();
    expect(list).toEqual([]);
    expect((await upload(PDF)).statusCode).toBe(201);
  });
});
