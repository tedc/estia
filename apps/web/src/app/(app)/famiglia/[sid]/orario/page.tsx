'use client';

import { useParams } from 'next/navigation';
import { useFamilyData } from '@/components/family';
import { TimetableGrid } from '@/components/timetable-grid';
import { Empty, ErrorNote, Loading } from '@/components/ui';

/** The class timetable as the family sees it. */
export default function FamilyTimetablePage() {
  const { sid } = useParams<{ sid: string }>();
  const { data, error, reload } = useFamilyData(sid, 1);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const entries = data.timetable?.entries ?? [];
  return (
    <>
      <h1 className="title">Orario</h1>
      {entries.length === 0 ? (
        <Empty title="L’orario non è ancora pubblicato." />
      ) : (
        <TimetableGrid
          bells={data.bells}
          caption="Orario settimanale della classe"
          items={entries.map((e) => ({
            key: e.id,
            weekday: e.weekday,
            slot: e.slot,
            content: (
              <>
                <strong>{e.subjectName}</strong>
                <br />
                {e.teacherName}
              </>
            ),
          }))}
        />
      )}
    </>
  );
}
