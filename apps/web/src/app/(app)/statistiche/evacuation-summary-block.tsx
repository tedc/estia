'use client';

import { EvacuationSummarySchema } from '@registro/contracts';
import { useSession } from '@/components/session';
import { Block, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate } from '@/lib/format';

/**
 * The year's evacuations by class, for the presidenza (HYB-11): roll calls of drills and of other
 * evacuations, how many with someone missing, the last one; the classes without one stand out.
 */
export function EvacuationSummaryBlock({ schoolYearId }: { schoolYearId: string }) {
  const { call } = useSession();
  const { data, error, reload } = useLoad(
    () =>
      call(`/evacuation-summary?schoolYearId=${schoolYearId}`, { schema: EvacuationSummarySchema }),
    [call, schoolYearId],
  );
  return (
    <Block
      title="Prove di evacuazione"
      hint="Appelli al punto di raccolta salvati nell’anno"
      className="wide"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        error ? null : (
          <Loading rows={3} />
        )
      ) : data.classes.length === 0 ? (
        <p className="empty">Nessuna classe nell’anno.</p>
      ) : (
        <Scroll>
          <table className="table">
            <caption className="sr-only">Appelli di evacuazione per classe</caption>
            <thead>
              <tr>
                <th scope="col">Classe</th>
                <th scope="col" className="r">
                  Prove
                </th>
                <th scope="col" className="r">
                  Altre evacuazioni
                </th>
                <th scope="col" className="r">
                  Con mancanti
                </th>
                <th scope="col">Ultimo appello</th>
              </tr>
            </thead>
            <tbody>
              {data.classes.map((c) => (
                <tr key={c.classGroupId}>
                  <th scope="row">{c.className}</th>
                  <td className="r num">{c.drills}</td>
                  <td className="r num">{c.other}</td>
                  <td className="r">
                    {c.withMissing ? (
                      <span className="tag red">{c.withMissing}</span>
                    ) : (
                      <span className="num">0</span>
                    )}
                  </td>
                  <td>
                    {c.lastOn ? (
                      formatDate(c.lastOn)
                    ) : (
                      <span className="tag amber">nessuna prova</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
    </Block>
  );
}
