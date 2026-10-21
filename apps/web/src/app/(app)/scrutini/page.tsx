'use client';

import { ScrutinySummarySchema } from '@registro/contracts';
import Link from 'next/link';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { Empty, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatInstant } from '@/lib/format';

/** Where each class stands with its scrutinies. */
export default function ScrutiniesPage() {
  const { call, can, myClasses, directory } = useSession();
  const classes = can.office ? (directory?.classes ?? []) : myClasses;
  const { data, error, reload } = useLoad(
    () =>
      Promise.all(
        classes.map(async (c) => ({
          cls: c,
          list: await call(`/classes/${c.id}/scrutinies`, {
            schema: z.array(ScrutinySummarySchema),
          }),
        })),
      ),
    [call, classes],
  );
  return (
    <>
      <PageHead
        title="Scrutini"
        subtitle="Il tabellone di ogni classe, con le proposte dei docenti."
      />
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading />
      ) : data.length === 0 ? (
        <Empty title="Nessuna classe." />
      ) : (
        <div className="wrap" style={{ marginTop: 16 }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Classe</th>
                <th scope="col">Scrutini</th>
                <th scope="col" className="r">
                  Tabellone
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map(({ cls, list }) => (
                <tr key={cls.id}>
                  <th scope="row">{cls.name}</th>
                  <td>
                    {list.length === 0 ? (
                      <span className="label">Nessuno scrutinio aperto</span>
                    ) : (
                      <div className="tags">
                        {list.map((s) => (
                          <span key={s.id} className={`tag${s.closedAt ? ' green' : ' amber'}`}>
                            {s.isFinal ? 'Finale' : 'Intermedio'}:{' '}
                            {s.closedAt ? `chiuso il ${formatInstant(s.closedAt)}` : 'aperto'}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="r">
                    <Link className="btn small line" href={`/classi/${cls.id}/scrutinio`}>
                      Apri
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
