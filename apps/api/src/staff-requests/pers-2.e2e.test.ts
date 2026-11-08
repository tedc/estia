import { addDays, isoWeekday } from '@registro/domain';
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

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
let DAY = addDays(today, 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);

// A request of the personnel desk takes attachments (a self-certification, a certificate number
// is not enough): a new owner kind `staff_request` at the end of ATTACHMENT_OWNER_KINDS, with the
// access of the request in apps/api/src/attachments/owner-access.ts: the applicant attaches while
// the request is pending; the applicant and who decides it (principal or DSGA) read; nobody
// else, not even the office, as for the reserved protocol entry of the request.
// Permission tests that must stay green: apps/api/src/attachments/attachments.e2e.test.ts
// (`attachment_access_denied`), apps/api/src/staff-requests/staff-requests.e2e.test.ts
// (`role_required`, `not_your_decision`, `own_request`).
describe.skipIf(!HAS_TEST_DATABASE)('personnel desk: attachments to a request (PERS-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const query = () =>
    `ownerKind=staff_request&ownerId=${ids.request}&filename=autocertificazione.pdf`;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    ids.request = await created(
      s.teacher.client.post('/staff-requests', {
        kind: 'personal_permit',
        startsOn: DAY,
        endsOn: DAY,
        reason: 'Motivi di famiglia',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is attached by the applicant only', async () => {
    expect(error(await s.otherTeacher.client.postBytes(`/attachments?${query()}`, PDF))).toEqual([
      403,
      'attachment_access_denied',
    ]);
    const response = await s.teacher.client.postBytes(`/attachments?${query()}`, PDF);
    expect(response.statusCode).toBe(201);
    ids.attachment = response.json().id;
  });

  it('is read by the applicant and by who decides, and by nobody else', async () => {
    for (const client of [s.teacher.client, principal.client])
      expect((await client.get(`/attachments/${ids.attachment}/content`)).statusCode).toBe(200);
    for (const client of [s.otherTeacher.client, s.secretary, s.parent.client])
      expect(error(await client.get(`/attachments/${ids.attachment}/content`))).toEqual([
        403,
        'attachment_access_denied',
      ]);
    const listed = (
      await principal.client.get(`/attachments?ownerKind=staff_request&ownerId=${ids.request}`)
    ).json();
    expect(listed).toMatchObject([{ id: ids.attachment, filename: 'autocertificazione.pdf' }]);
  });

  it('is no longer attached once the request is decided, nor withdrawn by who decides', async () => {
    expect(
      error(
        await principal.client.post(`/attachments/${ids.attachment}/withdraw`, {
          reason: 'Non serve',
        }),
      ),
    ).toEqual([403, 'attachment_access_denied']);
    expect(
      (await principal.client.post(`/staff-requests/${ids.request}/decide`, { status: 'approved' }))
        .statusCode,
    ).toBe(201);
    expect(error(await s.teacher.client.postBytes(`/attachments?${query()}`, PDF))).toEqual([
      422,
      'already_decided',
    ]);
    // The decided request keeps its file, still read by the applicant.
    expect((await s.teacher.client.get(`/attachments/${ids.attachment}/content`)).statusCode).toBe(
      200,
    );
  });

  it('is not attached to a withdrawn request', async () => {
    const id = await created(
      s.teacher.client.post('/staff-requests', {
        kind: 'personal_permit',
        startsOn: addDays(DAY, 7),
        endsOn: addDays(DAY, 7),
      }),
    );
    expect(
      (await s.teacher.client.post(`/staff-requests/${id}/withdraw`, { reason: 'Non serve più' }))
        .statusCode,
    ).toBe(201);
    const q = `ownerKind=staff_request&ownerId=${id}&filename=autocertificazione.pdf`;
    expect(error(await s.teacher.client.postBytes(`/attachments?${q}`, PDF))).toEqual([
      422,
      'staff_request_withdrawn',
    ]);
  });
});
