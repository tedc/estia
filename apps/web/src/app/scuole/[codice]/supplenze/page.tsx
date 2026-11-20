'use client';

import { type CoverSheet, CoverSheetSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { CoverSheetView } from '@/components/cover-sheet-view';
import { ErrorNote, Loading } from '@/components/ui';
import { api, messageOf } from '@/lib/api';
import { capitalize, longDate } from '@/lib/format';

/** Every opening is written in the school's audit log: a little less often than the app. */
const REFRESH_MS = 120_000;

/**
 * The day's cover sheet of a plesso from the link the presidenza gives the front desk (SUB-9),
 * without signing in: the code is after `#`, so the web server never receives it; only the page
 * sends it to the API. Read only; a new code from the presidenza makes the old link stop.
 */
export default function PublicCoverSheetPage() {
  const { codice } = useParams<{ codice: string }>();
  const [code, setCode] = useState<string | null>(null);
  const [data, setData] = useState<CoverSheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setCode(window.location.hash.slice(1) || '');
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const load = useCallback(() => {
    if (!code) return;
    api(`/public/schools/${encodeURIComponent(codice)}/cover-sheet/${encodeURIComponent(code)}`, {
      schema: CoverSheetSchema,
    })
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => setError(messageOf(e)));
  }, [codice, code]);
  useEffect(() => {
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    const visible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [load]);

  return (
    <main className="main" id="contenuto" style={{ maxWidth: 720, margin: '0 auto' }}>
      <header>
        <div className="crumbs">{data ? data.school.name : 'Scuola'}</div>
        <div className="head">
          <div style={{ minWidth: 0 }}>
            <h1 className="title">Supplenze di oggi</h1>
            <p className="subtitle">
              {data
                ? [
                    capitalize(longDate(data.date)),
                    data.campus ? `Plesso ${data.campus.name}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : 'Il foglio della portineria'}
            </p>
          </div>
        </div>
      </header>
      {code === '' ? (
        <ErrorNote error="Manca il codice: apri il collegamento completo che ti ha dato la presidenza." />
      ) : error ? (
        <ErrorNote error={error} retry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <CoverSheetView sheet={data} />
      )}
    </main>
  );
}
