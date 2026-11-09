import { addDays } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';

type Acks = {
  channels: Record<string, string>;
  measures: {
    measureId: string;
    progress: { where: string | null; at: string | null; askInRegister: boolean };
    views: { userId: string; at: string }[];
    delivery: { id: string; deliveredOn: string; signerName: string } | null;
    appeal: { id: string; filedOn: string; via: string } | null;
  }[];
  notes: {
    noteId: string;
    asked: boolean;
    progress: { where: string | null; askInRegister: boolean; signOnPaper: boolean };
    paper: { id: string } | null;
  }[];
};

/**
 * Measures and notes between paper and register (HYB-8): the family takes notice in the
 * register, the office records the receipt signed on paper and the appeals that came on paper or
 * by PEC with the day they were presented (the term counts from that day), a teacher marks the
 * «visto» signed on the diary; the school chooses which forms it uses.
 */
describe.skipIf(!HAS_TEST_DATABASE)('discipline between paper and register (HYB-8)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const today = todayInItaly();
  const ids: Record<string, string> = {};
  const acks = async (client = s.secretary): Promise<Acks> =>
    (await client.get(`/students/${s.studentId}/discipline-acknowledgements`)).json();
  const warning = (decidedOn: string) =>
    created(
      s.secretary.post('/disciplinary-measures', {
        studentId: s.studentId,
        body: 'class_council',
        kind: 'warning',
        decidedOn,
        description: 'Uso del telefono durante la verifica.',
      }),
    );
  const settings = (body: Record<string, string>) =>
    principal.client.post('/school/discipline-paper-settings', {
      measureNotice: 'both',
      appeal: 'both',
      noteAcknowledgement: 'both',
      noteAcknowledgementScope: 'disciplinary',
      ...body,
    });
  let principal: Awaited<ReturnType<typeof addMember>>;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    ids.recent = await warning(addDays(today, -2));
    ids.old = await warning(addDays(today, -19));
    const note = (kind: string) =>
      created(
        s.teacher.client.post('/notes', {
          classGroupId: s.classId,
          kind,
          date: '2026-10-20',
          text: kind === 'disciplinary' ? 'Disturba la lezione' : 'Compiti non svolti',
          studentIds: [s.studentId],
        }),
      );
    ids.disciplinaryNote = await note('disciplinary');
    ids.didacticNote = await note('didactic');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with both forms, and asks the family to take notice', async () => {
    const start = await acks(s.parent.client);
    expect(start.channels).toEqual({
      measureNotice: 'both',
      appeal: 'both',
      noteAcknowledgement: 'both',
    });
    const recent = start.measures.find((m) => m.measureId === ids.recent);
    expect(recent?.progress).toMatchObject({ where: null, askInRegister: true });
  });

  it('records the notice taken in the register, with date and time, once per person', async () => {
    expect(
      error(await s.teacher.client.post(`/disciplinary-measures/${ids.recent}/acknowledgement`)),
    ).toEqual([403, 'family_required']);
    await created(s.parent.client.post(`/disciplinary-measures/${ids.recent}/acknowledgement`));
    await created(s.parent.client.post(`/disciplinary-measures/${ids.recent}/acknowledgement`));
    const recent = (await acks()).measures.find((m) => m.measureId === ids.recent);
    expect(recent?.views).toHaveLength(1);
    expect(recent?.views[0]?.userId).toBe(s.parent.userId);
    expect(recent?.progress.where).toBe('register');
    expect(recent?.progress.askInRegister).toBe(false);
  });

  it('records the receipt signed on paper by a guardian, cancelled with a reason', async () => {
    const delivery = { deliveredOn: addDays(today, -1), guardianUserId: s.parent.userId };
    expect(
      error(await s.teacher.client.post(`/disciplinary-measures/${ids.old}/delivery`, delivery)),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await s.secretary.post(`/disciplinary-measures/${ids.old}/delivery`, {
          ...delivery,
          deliveredOn: addDays(today, 1),
        }),
      ),
    ).toEqual([422, 'delivery_date']);
    ids.delivery = await created(
      s.secretary.post(`/disciplinary-measures/${ids.old}/delivery`, delivery),
    );
    expect(
      error(await s.secretary.post(`/disciplinary-measures/${ids.old}/delivery`, delivery)),
    ).toEqual([422, 'already_marked']);
    let old = (await acks()).measures.find((m) => m.measureId === ids.old);
    expect(old?.delivery).toMatchObject({
      id: ids.delivery,
      deliveredOn: delivery.deliveredOn,
      signerName: 'Mamma Verdi',
    });
    expect(old?.progress).toMatchObject({ where: 'paper', at: delivery.deliveredOn });

    await created(
      s.secretary.post(`/disciplinary-measures/${ids.old}/delivery/cancel`, {
        reason: 'Firmata dal genitore sbagliato',
      }),
    );
    old = (await acks()).measures.find((m) => m.measureId === ids.old);
    expect(old?.delivery).toBeNull();
    expect(
      error(
        await s.secretary.post(`/disciplinary-measures/${ids.old}/delivery/cancel`, {
          reason: 'di nuovo',
        }),
      ),
    ).toEqual([404, 'delivery_not_found']);
    await created(
      s.secretary.post(`/disciplinary-measures/${ids.old}/delivery`, {
        deliveredOn: today,
        signerName: 'Mario Verdi, padre',
      }),
    );
  });

  it('records an appeal handed in at the office, the term counted from the day it was presented', async () => {
    const appeal = {
      filedOn: addDays(today, -5),
      via: 'paper',
      signerName: 'Mario Verdi',
      grounds: 'Ricorso consegnato a mano, vedi la scansione allegata.',
    };
    // Decided 19 days ago, presented 5 days ago (day 14): in time, though recorded today.
    ids.paperAppeal = await created(
      s.secretary.post(`/disciplinary-measures/${ids.old}/paper-appeals`, appeal),
    );
    expect(
      error(await s.secretary.post(`/disciplinary-measures/${ids.old}/paper-appeals`, appeal)),
    ).toEqual([422, 'appeal_standing']);
    const appeals = (await s.secretary.get(`/disciplinary-measures/${ids.old}/appeals`)).json();
    expect(appeals).toMatchObject([
      { id: ids.paperAppeal, filedOn: appeal.filedOn, via: 'paper', signerName: 'Mario Verdi' },
    ]);
    expect(
      error(
        await s.secretary.post(`/disciplinary-measures/${ids.recent}/paper-appeals`, {
          ...appeal,
          filedOn: addDays(today, -3),
        }),
      ),
    ).toEqual([422, 'filed_date']);
  });

  it('refuses an appeal presented after the term', async () => {
    const late = await warning(addDays(today, -30));
    expect(
      error(
        await s.secretary.post(`/disciplinary-measures/${late}/paper-appeals`, {
          filedOn: addDays(today, -10),
          via: 'pec',
          signerName: 'Mario Verdi',
          grounds: 'PEC del genitore.',
        }),
      ),
    ).toEqual([422, 'appeal_out_of_time']);
  });

  it('attaches the scanned receipt and the scanned appeal', async () => {
    const acksNow = await acks();
    const delivery = acksNow.measures.find((m) => m.measureId === ids.old)?.delivery;
    for (const [ownerKind, ownerId] of [
      ['disciplinary_measure_delivery', delivery?.id ?? ''],
      ['disciplinary_appeal', ids.paperAppeal ?? ''],
    ] as const) {
      const q = new URLSearchParams({ ownerKind, ownerId, filename: 'scansione.pdf' });
      const pdf = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
      expect(error(await s.teacher.client.postBytes(`/attachments?${q}`, pdf))[0]).toBe(403);
      const upload = await s.secretary.postBytes(`/attachments?${q}`, pdf);
      expect(upload.statusCode).toBe(201);
    }
  });

  it('asks the «visto» for the notes the school says; the family gives it in the register', async () => {
    const notes = (await acks(s.parent.client)).notes;
    expect(notes.find((n) => n.noteId === ids.disciplinaryNote)?.asked).toBe(true);
    expect(notes.find((n) => n.noteId === ids.didacticNote)?.asked).toBe(false);
    expect(
      error(
        await s.parent.client.post(`/notes/${ids.didacticNote}/acknowledgement`, {
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'note_not_asked']);
    await created(
      s.parent.client.post(`/notes/${ids.disciplinaryNote}/acknowledgement`, {
        studentId: s.studentId,
      }),
    );
    const after = (await acks()).notes.find((n) => n.noteId === ids.disciplinaryNote);
    expect(after?.progress.where).toBe('register');
  });

  it('lets a teacher of the class mark the «visto» signed on the diary', async () => {
    expect((await settings({ noteAcknowledgementScope: 'all' })).statusCode).toBe(201);
    expect(
      error(
        await s.otherTeacher.client.post(`/notes/${ids.didacticNote}/paper-acknowledgement`, {
          studentId: s.studentId,
        }),
      ),
    ).toEqual([403, 'not_your_class']);
    const id = await created(
      s.teacher.client.post(`/notes/${ids.didacticNote}/paper-acknowledgement`, {
        studentId: s.studentId,
      }),
    );
    const note = (await acks()).notes.find((n) => n.noteId === ids.didacticNote);
    expect(note).toMatchObject({ asked: true, paper: { id }, progress: { where: 'paper' } });
    await created(
      s.teacher.client.post(`/notes/${ids.didacticNote}/paper-acknowledgement/cancel`, {
        studentId: s.studentId,
        reason: 'Segnato per lo studente sbagliato',
      }),
    );
    expect((await acks()).notes.find((n) => n.noteId === ids.didacticNote)?.paper).toBeNull();
  });

  it('follows the school: only the register refuses paper, only paper refuses the register', async () => {
    expect((await settings({ measureNotice: 'register', appeal: 'paper' })).statusCode).toBe(201);
    const fresh = await warning(today);
    expect(
      error(
        await s.secretary.post(`/disciplinary-measures/${fresh}/delivery`, {
          deliveredOn: today,
          signerName: 'Mario Verdi',
        }),
      ),
    ).toEqual([422, 'paper_not_used']);
    expect(
      error(
        await s.parent.client.post(`/disciplinary-measures/${fresh}/appeals`, {
          grounds: 'Il fatto non è avvenuto come descritto.',
        }),
      ),
    ).toEqual([422, 'register_not_used']);
    expect(
      (await settings({ measureNotice: 'paper', noteAcknowledgement: 'register' })).statusCode,
    ).toBe(201);
    expect(
      error(await s.parent.client.post(`/disciplinary-measures/${fresh}/acknowledgement`)),
    ).toEqual([422, 'register_not_used']);
    expect(
      error(
        await s.teacher.client.post(`/notes/${ids.didacticNote}/paper-acknowledgement`, {
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'paper_not_used']);
    // Only the presidenza changes the choice.
    expect(
      error(
        await s.teacher.client.post('/school/discipline-paper-settings', {
          measureNotice: 'both',
          appeal: 'both',
          noteAcknowledgement: 'both',
          noteAcknowledgementScope: 'none',
        }),
      ),
    ).toEqual([403, 'role_required']);
  });
});
