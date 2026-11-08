'use client';

import {
  PublishedOutcomesSchema,
  type StudentReportCards,
  StudentReportCardsSchema,
} from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ReportCardDialog } from '@/components/report-card';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ApiRequestError } from '@/lib/api';
import { formatInstant, PUBLISHED_OUTCOME_LABELS } from '@/lib/format';

type Card = StudentReportCards[number];

/** The pagelle of the closed scrutinies, newest first: read on screen or saved as PDF. */
export default function FamilyReportCardsPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call, download, myStudents } = useSession();
  const classGroupId = myStudents.find((s) => s.id === sid)?.classGroupId ?? null;
  const toast = useToast();
  const [open, setOpen] = useState<Card | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/students/${sid}/report-cards`, { schema: StudentReportCardsSchema }),
    [call, sid],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const name = (c: Card) => `Pagella del ${c.periodName.toLowerCase()} ${c.schoolYear}`;
  return (
    <>
      <h1 className="title">Pagelle</h1>
      {data.length === 0 ? (
        <Empty title="Nessuna pagella per ora.">
          La pagella compare qui quando il consiglio di classe chiude lo scrutinio del periodo.
        </Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 12 }}>
          {data.map((c) => (
            <li key={c.scrutinyId} className="todo">
              <div className="what">
                {name(c)}
                <small>
                  {c.className}, scrutinio chiuso il {formatInstant(c.closedAt)}
                </small>
              </div>
              {c.isFinal ? <span className="tag accent">Finale</span> : null}
              <div className="actions">
                <button type="button" className="btn line small" onClick={() => setOpen(c)}>
                  Leggi
                </button>
                <button
                  type="button"
                  className="btn ghost small"
                  aria-label={`Scarica in PDF la ${name(c).toLowerCase()}`}
                  onClick={() =>
                    void toast.run(
                      () =>
                        download(
                          `/scrutinies/${c.scrutinyId}/report-cards/${sid}/pdf`,
                          `pagella-${c.schoolYear.replace('/', '-')}-${c.periodName.toLowerCase().replace(/\s+/g, '-')}.pdf`,
                        ),
                      'Pagella scaricata',
                    )
                  }
                >
                  Scarica PDF
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {classGroupId ? <PublishedOutcomes classGroupId={classGroupId} /> : null}
      {open ? (
        <ReportCardDialog
          scrutinyId={open.scrutinyId}
          studentId={sid}
          title={name(open)}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

/**
 * The tabellone of the class, once the chair publishes it: names and «ammesso / non ammesso»,
 * never grades (Garante privacy). Not published, or no longer: an empty state.
 */
function PublishedOutcomes({ classGroupId }: { classGroupId: string }) {
  const { call } = useSession();
  const loaded = useLoad(
    () =>
      call(`/classes/${classGroupId}/published-outcomes`, { schema: PublishedOutcomesSchema })
        .then((tabellone) => ({ tabellone }))
        .catch((e: unknown) => {
          if (e instanceof ApiRequestError && e.code === 'outcomes_not_published')
            return { tabellone: null };
          throw e;
        }),
    [call, classGroupId],
  );
  if (loaded.error) return <ErrorNote error={loaded.error} retry={loaded.reload} />;
  if (!loaded.data) return <Loading rows={2} />;
  const data = loaded.data.tabellone;
  if (!data)
    return (
      <Block title="Tabellone della classe">
        <Empty title="Il tabellone non è pubblicato.">
          Compare qui quando il coordinatore pubblica gli esiti dello scrutinio finale.
        </Empty>
      </Block>
    );
  return (
    <Block
      title={`Tabellone della classe ${data.className}`}
      hint={`${data.periodName} ${data.schoolYear}, pubblicato il ${formatInstant(data.publishedAt)}`}
    >
      <table className="table">
        <caption className="label">
          Esiti dello scrutinio finale: solo ammesso o non ammesso
        </caption>
        <thead>
          <tr>
            <th scope="col">Studente</th>
            <th scope="col">Esito</th>
          </tr>
        </thead>
        <tbody>
          {data.students.map((s) => (
            <tr key={s.studentId}>
              <th scope="row">
                {s.familyName} {s.givenName}
              </th>
              <td>{PUBLISHED_OUTCOME_LABELS[s.outcome] ?? 'Esito'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Block>
  );
}
