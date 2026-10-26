'use client';

import { type StudentReportCards, StudentReportCardsSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ReportCardDialog } from '@/components/report-card';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatInstant } from '@/lib/format';

type Card = StudentReportCards[number];

/** The pagelle of the closed scrutinies, newest first: read on screen or saved as PDF. */
export default function FamilyReportCardsPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call, download } = useSession();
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
