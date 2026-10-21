'use client';

import { ClassTimetableSchema, SlotTimeSchema } from '@registro/contracts';
import Link from 'next/link';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { TimetableGrid } from '@/components/timetable-grid';
import { Empty, ErrorNote, Loading, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatMinutes, todayIso } from '@/lib/format';
import { bellSchedule } from '@/lib/slots';

/** The teacher's own week, gathered from the timetables of their classes. */
export default function MyTimetablePage() {
  const { call, myClasses, me } = useSession();
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [slotTimes, timetables] = await Promise.all([
      call(`/slot-times?on=${today}`, { schema: z.array(SlotTimeSchema) }),
      Promise.all(
        myClasses.map(async (c) => ({
          cls: c,
          t: await call(`/classes/${c.id}/timetable?on=${today}`, { schema: ClassTimetableSchema }),
        })),
      ),
    ]);
    return { bells: bellSchedule(slotTimes), timetables };
  }, [call, myClasses, today]);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const mine = data.timetables.flatMap(({ cls, t }) =>
    t.entries.filter((e) => e.teacherId === me.user.id).map((e) => ({ ...e, className: cls.name })),
  );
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
