'use client';

import { PublicAlboSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { ErrorNote, Loading, Scroll, Segmented } from '@/components/ui';
import { api, apiUrl, messageOf } from '@/lib/api';
import { formatDate, NOTICE_KIND_LABELS } from '@/lib/format';

type Albo = z.infer<typeof PublicAlboSchema>;

/** The albo online of a school, for everyone, without signing in (L. 69/2009, art. 32). */
export default function PublicAlboPage() {
  const { codice } = useParams<{ codice: string }>();
  const [view, setView] = useState<'current' | 'archive'>('current');
  const [data, setData] = useState<Albo | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    api(`/public/schools/${encodeURIComponent(codice)}/notices?view=${view}`, {
      schema: PublicAlboSchema,
    })
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => setError(messageOf(e)));
  }, [codice, view]);

  return (
    <main className="main" id="contenuto" style={{ maxWidth: 1100, margin: '0 auto' }}>
      <header>
        <div className="crumbs">
          {data ? data.school.name : 'Scuola'} ·{' '}
          <Link href={`/scuole/${codice}/trasparenza`}>Amministrazione trasparente</Link> ·{' '}
          <Link href={`/scuole/${codice}/libri`}>Libri di testo</Link>
        </div>
        <div className="head">
          <div>
            <h1 className="title">Albo online</h1>
            <p className="subtitle">
              {data
                ? `${data.school.name}, codice ${data.school.ministryCode}`
                : 'Atti pubblicati dalla scuola'}
            </p>
          </div>
          <Segmented
            label="Quali atti"
            value={view}
            onChange={setView}
            options={[
              ['current', 'In pubblicazione'],
              ['archive', 'Archivio storico'],
            ]}
          />
        </div>
      </header>
      {error ? (
        <ErrorNote error={error} />
      ) : !data ? (
        <Loading />
      ) : data.notices.length === 0 ? (
        <p className="empty">
          {view === 'current'
            ? 'Nessun atto in pubblicazione in questo momento. Gli atti scaduti sono nell’archivio storico.'
            : 'L’archivio storico è vuoto.'}
        </p>
      ) : (
        <Scroll style={{ marginTop: 20 }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Numero</th>
                <th scope="col">Atto</th>
                <th scope="col">Pubblicazione</th>
                <th scope="col" className="r">
                  Documento
                </th>
              </tr>
            </thead>
            <tbody>
              {data.notices.map((n) => (
                <tr key={n.id} className={n.cancelledAt ? 'cancelled' : undefined}>
                  <th scope="row" className="num">
                    {n.signature}
                  </th>
                  <td>
                    <span style={n.cancelledAt ? { textDecoration: 'line-through' } : undefined}>
                      {n.subject}
                    </span>
                    <div className="label">
                      {NOTICE_KIND_LABELS[n.kind]}
                      {n.protocolSignature ? `, protocollo ${n.protocolSignature}` : ''}
                      {n.cancelledAt
                        ? `. Annullato il ${formatDate(n.cancelledAt)}: ${n.cancellationReason ?? ''}`
                        : ''}
                    </div>
                  </td>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>
                    dal {formatDate(n.publishedFrom)} al {formatDate(n.publishedUntil)}
                  </td>
                  <td className="r">
                    {n.document ? (
                      <a
                        href={apiUrl(
                          `/public/schools/${encodeURIComponent(codice)}/files/${n.document.id}`,
                        )}
                      >
                        {/* Visible words first, then which act (WCAG 2.5.3). */}
                        Scarica ({Math.max(1, Math.round(n.document.sizeBytes / 1024))} kB)
                        <span className="sr-only">
                          : atto {n.signature}, {n.document.filename}
                        </span>
                      </a>
                    ) : (
                      <span className="label">Non disponibile</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
    </main>
  );
}
