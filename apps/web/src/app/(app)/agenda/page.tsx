'use client';

import { AgendaSchema } from '@registro/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { AgendaWeek } from '@/components/agenda-week';
import { useSession } from '@/components/session';
import { Block, Empty, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { addDays, mondayOf, shortDate, todayIso } from '@/lib/format';

/** The teacher's week across all their classes: tests and homework due. */
export default function AgendaPage() {
  const { call, myClasses, subjectName } = useSession();
  const [monday, setMonday] = useState(mondayOf(todayIso()));
  const { data, error, reload } = useLoad(
    () =>
      Promise.all(
        myClasses.map(async (c) => ({
          label: c.name,
          classId: c.id,
          agenda: await call(`/classes/${c.id}/agenda?from=${monday}&to=${addDays(monday, 6)}`, {
            schema: AgendaSchema,
          }),
        })),
      ),
    [call, myClasses, monday],
  );
  return (
    <>
      <PageHead
        title="Agenda"
        subtitle={`Settimana dal ${shortDate(monday).slice(4)} al ${shortDate(addDays(monday, 4)).slice(4)}, tutte le tue classi`}
        aside={
          <div className="actions">
            <button
              type="button"
              className="btn small ghost icon"
              aria-label="Settimana precedente"
              onClick={() => setMonday(addDays(monday, -7))}
            >
              ‹
            </button>
            <button
              type="button"
              className="btn small line"
              onClick={() => setMonday(mondayOf(todayIso()))}
            >
              Questa settimana
            </button>
            <button
              type="button"
              className="btn small ghost icon"
              aria-label="Settimana successiva"
              onClick={() => setMonday(addDays(monday, 7))}
            >
              ›
            </button>
          </div>
        }
      />
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {myClasses.length === 0 ? (
        <Empty title="Non hai classi.">
          Quando la segreteria ti assegna una cattedra, qui trovi verifiche e compiti.
        </Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <AgendaWeek monday={monday} sources={data} subjectName={subjectName} />
          <Block title="Programma una verifica">
            <p className="label" style={{ marginTop: 10 }}>
              Si programma dalla classe, che controlla subito i limiti del collegio:{' '}
              {data.map((d, i) => (
                <span key={d.classId}>
                  {i > 0 ? ', ' : ''}
                  <Link href={`/classi/${d.classId}/agenda`}>{d.label}</Link>
                </span>
              ))}
              .
            </p>
          </Block>
        </>
      )}
    </>
  );
}
