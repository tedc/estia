import type { AttendanceEvent } from '@registro/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  JustificationFormSheet,
  JustificationScanFields,
  justificationOrigin,
  toJustify,
} from './justifications';

const event = (id: string, over: Partial<AttendanceEvent> = {}): AttendanceEvent => ({
  id,
  studentId: 'stu_1',
  date: '2026-10-19',
  kind: 'absence',
  slot: null,
  minutes: null,
  clockTime: null,
  authorisation: null,
  standingPermissionId: null,
  requiresJustification: true,
  justified: false,
  justification: null,
  cancellation: null,
  ...over,
});

const paper = {
  id: 'jst_1',
  channel: 'paper',
  paperDocument: 'booklet',
  signedBy: { kind: 'guardian', guardianshipId: 'gdn_1' },
  signedOn: '2026-10-20',
  justifiedBy: 'usr_1',
  justifiedAt: '2026-10-20T08:00:00.000Z',
  accepted: false,
};

describe('justifications (HYB-4)', () => {
  it('keeps to justify only the live absences without a justification', () => {
    const events = [
      event('a'),
      event('b', { justified: true, justification: paper }),
      event('c', { requiresJustification: false }),
      event('d', {
        cancellation: {
          cancelledAt: '2026-10-19T10:00:00.000Z',
          cancelledBy: 'usr_1',
          reason: 'errore',
        },
      }),
    ];
    expect(toJustify(events).map((e) => e.id)).toEqual(['a']);
  });

  it('says where a justification came from', () => {
    expect(justificationOrigin(event('b', { justification: paper }), () => 'Mamma Verdi')).toBe(
      'Libretto, firmata da Mamma Verdi, il 20/10/2026',
    );
    expect(
      justificationOrigin(
        event('b', {
          justification: { ...paper, signedBy: { kind: 'student', guardianshipId: null } },
        }),
      ),
    ).toBe('Libretto, firmata dallo studente, il 20/10/2026');
    expect(
      justificationOrigin(event('b', { justification: { ...paper, channel: 'register' } })),
    ).toBe('Nel registro');
    expect(justificationOrigin(event('a'))).toBeNull();
  });

  it('prints the form with the absences to justify already written and the signature', () => {
    const html = renderToStaticMarkup(
      <JustificationFormSheet
        school="Istituto Galilei"
        student="Giulia Verdi"
        className="4ª B"
        events={[event('a')]}
      />,
    );
    expect(html).toContain('lang="it"');
    expect(html).toContain('Istituto Galilei');
    expect(html).toContain('Giustificazione delle assenze');
    expect(html).toContain('Giulia Verdi · 4ª B');
    expect(html).toContain('Lunedì 19 ottobre: assenza');
    expect(html).toContain('Firma del genitore o dello studente maggiorenne');
  });

  it('offers to attach the scan of a paper justification, and only lists it once cancelled', () => {
    const attach = async () => true;
    const html = renderToStaticMarkup(
      <JustificationScanFields
        justificationId="jst_1"
        files={[]}
        onAttach={attach}
        onDownload={() => {}}
      />,
    );
    expect(html).toContain('type="file"');
    expect(html).toContain('Scansione del libretto o del modulo');
    expect(html).toContain('Allega');
    const listed = renderToStaticMarkup(
      <JustificationScanFields justificationId="jst_1" files={[]} onDownload={() => {}} />,
    );
    expect(listed).not.toContain('type="file"');
    expect(listed).toContain('Nessuna scansione allegata.');
  });
});
