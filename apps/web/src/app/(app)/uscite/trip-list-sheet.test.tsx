import type { FieldTrip } from '@registro/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { commitmentText, TripListSheet } from './trip-list-sheet';

const progress = (where: string | null, at: string | null) => ({
  where,
  at,
  askInRegister: where === null,
  signOnPaper: where === null,
});

const trip: FieldTrip = {
  id: 'fdt_1',
  kind: 'outing',
  title: 'Museo Egizio',
  destination: 'Torino',
  startsOn: '2026-11-20',
  endsOn: '2026-11-20',
  fromSlot: null,
  toSlot: null,
  classGroupIds: ['cls_4b'],
  approvedAt: null,
  cancellation: null,
  organiserId: 'usr_1',
  consentFormId: 'cnf_1',
  participants: [
    {
      id: 'tpp_1',
      studentId: 'stu_1',
      givenName: 'Giulia',
      familyName: 'Verdi',
      authorisation: 'accepted',
      classGroupId: 'cls_4b',
    },
    {
      id: 'tpp_2',
      studentId: 'stu_2',
      givenName: 'Luca',
      familyName: 'Bruni',
      authorisation: null,
      classGroupId: 'cls_4b',
    },
  ],
  companions: [
    {
      id: 'tpc_1',
      teacherId: 'usr_1',
      displayName: 'Prof. Rossi',
      commitment: progress('register', '2026-11-08T09:00:00.000Z'),
      paperCommitment: null,
    },
    {
      id: 'tpc_2',
      teacherId: 'usr_2',
      displayName: 'Prof. Bianchi',
      commitment: progress('paper', '2026-11-08T10:00:00.000Z'),
      paperCommitment: {
        id: 'tcp_1',
        recordedAt: '2026-11-08T10:00:00.000Z',
        recordedBy: 'usr_3',
        signedOn: '2026-11-07',
      },
    },
  ],
  studentsPerCompanion: 15,
  requiredCompanions: 1,
  committedCompanions: 2,
};

describe('TripListSheet', () => {
  it('lists only the authorised participants, with the companions and their duty', () => {
    const html = renderToStaticMarkup(
      <TripListSheet
        school="Istituto Galilei"
        trip={trip}
        className={() => '4ª B'}
        printedAt="2026-11-08T09:05:00.000Z"
      />,
    );
    expect(html).toContain('Partecipanti autorizzati: Museo Egizio');
    expect(html).toContain('Verdi Giulia');
    expect(html).not.toContain('Bruni');
    expect(html).toContain('4ª B');
    expect(html).toContain('Prof. Rossi');
    expect(html).toContain('firmato sul foglio il 07/11/2026');
  });

  it('says where each companion took on the duty of supervision', () => {
    expect(commitmentText(trip.companions[0] as FieldTrip['companions'][number])).toMatch(
      /nel registro il/,
    );
    expect(
      commitmentText({
        id: 'tpc_3',
        teacherId: 'usr_4',
        displayName: 'X',
        commitment: progress(null, null),
      }),
    ).toBe('obbligo di vigilanza non ancora assunto');
  });
});
