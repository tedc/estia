'use client';

import { EnrollmentSchema, MandatoryHoursSchema, StudentPctoSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { z } from 'zod';
import { MandatoryHours } from '@/components/register/side-panels';
import { useSession } from '@/components/session';
import { Block, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { byName, hours, todayIso } from '@/lib/format';
import { DaySheetBlock } from './day-sheet-block';

/**
 * The class's sheet of the day (signed in the register or on paper, HYB-11), hours required across
 * subjects, and PCTO hours of each student.
 */
export default function ClassHoursPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call } = useSession();
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [mandatory, enrollments] = await Promise.all([
      call(`/classes/${classId}/mandatory-hours`, { schema: MandatoryHoursSchema }),
      call(`/classes/${classId}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
    ]);
    const pcto = await Promise.all(
      enrollments.map((e) =>
        call(`/students/${e.studentId}/pcto`, { schema: StudentPctoSchema }).catch(() => null),
      ),
    );
    return { mandatory, enrollments, pcto };
  }, [call, classId, today]);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const rows = data.enrollments
    .map((e) => ({
      id: e.studentId,
      givenName: e.student.givenName,
      familyName: e.student.familyName,
      pcto: data.pcto.find((p) => p?.studentId === e.studentId) ?? null,
    }))
    .sort(byName);
  return (
    <div className="cols">
      <DaySheetBlock classId={classId} />
      <MandatoryHours data={{ hours: data.mandatory }} />
      <Block
        title="PCTO"
        hint="Le attività si registrano dalla scheda dello studente"
        className="wide"
      >
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Studente</th>
                <th scope="col">Attività</th>
                <th scope="col" className="r">
                  Ore
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <Link href={`/studenti/${r.id}`} style={{ color: 'inherit' }}>
                      {r.familyName} {r.givenName}
                    </Link>
                  </th>
                  <td className="label">
                    {r.pcto
                      ? r.pcto.activities
                          .filter((a) => !a.cancellation)
                          .map((a) => a.activity)
                          .join(', ') || 'Nessuna'
                      : 'Non visibile'}
                  </td>
                  <td className="r">
                    <strong className="num">{r.pcto ? hours(r.pcto.totalMinutes) : '–'}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      </Block>
    </div>
  );
}
