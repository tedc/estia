'use client';

import { EvacuationListSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useSession } from '@/components/session';
import { ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { capitalize, longDate, ordinal, PRESENCE_LABELS } from '@/lib/format';

/**
 * Who must be at the assembly point, now: printable on one page, with a box to tick for each
 * student. The API works out absences, entries, exits, out of class and religion.
 */
export default function EvacuationPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, className } = useSession();
  const [slot, setSlot] = useState<string>('');
  const { data, error, reload } = useLoad(
    () =>
      call(`/classes/${classId}/evacuation-list${slot ? `?slot=${slot}` : ''}`, {
        schema: EvacuationListSchema,
      }),
    [call, classId, slot],
  );
  // The header and the hour picker stay visible on errors: out of lesson hours «now» has no list,
  // and the teacher must still be able to pick an hour.
  return (
    <section aria-labelledby="evac" style={{ marginTop: 18 }}>
      <div className="head">
        <div>
          <h2 id="evac" className="title" style={{ color: 'var(--red)' }}>
            Elenco di evacuazione, {className(classId)}
          </h2>
          {data ? (
            <p className="subtitle">
              {capitalize(longDate(data.date))}, {ordinal(data.slot)} ora
              {data.time ? `, alle ${data.time}` : ''}. Devono essere al punto di raccolta:{' '}
              <strong>{data.expected.length}</strong>.
            </p>
          ) : null}
        </div>
        <div className="actions no-print">
          <label className="label actions">
            Ora
            <select
              className="input small"
              style={{ width: 'auto' }}
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
            >
              <option value="">Adesso</option>
              {Array.from({ length: 8 }, (_, i) => i + 1).map((s) => (
                <option key={s} value={s}>
                  {ordinal(s)} ora
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn small line" onClick={() => void reload()}>
            Aggiorna
          </button>
          <button type="button" className="btn small" onClick={() => window.print()}>
            Stampa
          </button>
        </div>
      </div>
      {error ? (
        <div style={{ marginTop: 16 }}>
          <ErrorNote error={error} retry={reload} />
          {!slot ? <p className="label">Scegli un’ora qui sopra per preparare l’elenco.</p> : null}
        </div>
      ) : !data ? (
        <Loading text="Preparo l’elenco…" />
      ) : (
        <div className="cols">
          <div className="wide">
            <table className="table" style={{ marginTop: 16, fontSize: 17 }}>
              <caption className="sr-only">Studenti attesi al punto di raccolta</caption>
              <thead>
                <tr>
                  <th scope="col">N.</th>
                  <th scope="col">Studente</th>
                  <th scope="col" className="c">
                    Presente al punto di raccolta
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.expected.map((p, i) => (
                  <tr key={p.studentId}>
                    <td className="num">{i + 1}</td>
                    <th scope="row">
                      {p.familyName} {p.givenName}
                    </th>
                    <td className="c">
                      <input
                        type="checkbox"
                        style={{ width: 22, height: 22 }}
                        aria-label={`${p.familyName} ${p.givenName} presente`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h3 style={{ fontSize: 15.5, fontWeight: 600, marginTop: 16 }}>
              Non in aula ({data.away.length})
            </h3>
            <ul className="plain stack tight" style={{ marginTop: 8 }}>
              {data.away.map((p) => (
                <li key={p.studentId}>
                  {p.familyName} {p.givenName}{' '}
                  <span className="label">— {PRESENCE_LABELS[p.status] ?? p.status}</span>
                </li>
              ))}
            </ul>
            {data.away.length === 0 ? (
              <p className="label">Tutti gli iscritti sono in aula.</p>
            ) : null}
            <p className="label" style={{ marginTop: 16 }}>
              Firma del docente: ______________________
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
