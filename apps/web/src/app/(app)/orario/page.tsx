'use client';

import { MyTimetableSchema, SlotTimeSchema } from '@registro/contracts';
import Link from 'next/link';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { TimetableGrid } from '@/components/timetable-grid';
import { Empty, ErrorNote, Loading, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatMinutes, todayIso } from '@/lib/format';
import { bellSchedule } from '@/lib/slots';

/** The teacher's own week across their classes (`GET /me/timetable`). */
export default function MyTimetablePage() {
  const { call } = useSession();
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [slotTimes, week] = await Promise.all([
      call(`/slot-times?on=${today}`, { schema: z.array(SlotTimeSchema) }),
      call(`/me/timetable?on=${today}`, { schema: MyTimetableSchema }),
    ]);
    return { bells: bellSchedule(slotTimes), week };
  }, [call, today]);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const mine = data.week.entries;
  const minutes = mine.reduce((n, e) => n + e.durationMinutes, 0);
  return (
    <>
      <PageHead
        title="Il mio orario"
        aside={
          <div className="stats">
            <Stat label="Ore a settimana" value={formatMinutes(minutes)} />
            <Stat label="Classi" value={new Set(mine.map((e) => e.classGroupId)).size} />
          </div>
        }
      />
      {mine.length === 0 ? (
        <Empty title="Nessuna ora in orario.">
          La segreteria carica l’orario delle classi; finché manca, firmi le ore dal registro di
          classe.
        </Empty>
      ) : (
        <TimetableGrid
          bells={data.bells}
          caption="Il mio orario settimanale"
          items={mine.map((e) => ({
            key: e.id,
            weekday: e.weekday,
            slot: e.slot,
            content: (
              <Link
                href={`/classi/${e.classGroupId}`}
                style={{ color: 'inherit', textDecoration: 'none' }}
              >
                <strong>{e.className}</strong>
                <br />
                {e.subjectName}
              </Link>
            ),
          }))}
        />
      )}
    </>
  );
}
