'use client';

import { PublicTransparencySchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { ErrorNote, Loading } from '@/components/ui';
import { api, apiUrl, messageOf } from '@/lib/api';
import { formatDate } from '@/lib/format';

type Transparency = z.infer<typeof PublicTransparencySchema>;

/** Amministrazione trasparente of a school, for everyone, without signing in. */
export default function PublicTransparencyPage() {
  const { codice } = useParams<{ codice: string }>();
  const [data, setData] = useState<Transparency | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api(`/public/schools/${encodeURIComponent(codice)}/transparency`, {
      schema: PublicTransparencySchema,
    })
      .then(setData)
      .catch((e: unknown) => setError(messageOf(e)));
  }, [codice]);

  return (
    <main className="main" id="contenuto" style={{ maxWidth: 1000, margin: '0 auto' }}>
      <header>
        <div className="crumbs">
          {data ? data.school.name : 'Scuola'} ·{' '}
          <Link href={`/scuole/${codice}/albo`}>Albo online</Link>
        </div>
        <div className="head">
          <div>
            <h1 className="title">Amministrazione trasparente</h1>
            <p className="subtitle">
              {data
                ? `${data.school.name}, codice ${data.school.ministryCode} (D.Lgs. 33/2013)`
                : 'D.Lgs. 33/2013'}
            </p>
          </div>
        </div>
      </header>
      {error ? (
        <ErrorNote error={error} />
      ) : !data ? (
        <Loading />
      ) : data.sections.length === 0 ? (
        <p className="empty">La scuola non ha ancora pubblicato le sezioni.</p>
      ) : (
        data.sections.map((s) => {
          const level = s.parentSlug ? 3 : 2;
          const Heading = level === 2 ? 'h2' : 'h3';
          const ItemHeading = level === 2 ? 'h3' : 'h4';
          const updated = s.items
            .map((i) => i.updatedAt)
            .sort()
            .at(-1);
          return (
            <section key={s.slug} className="block" aria-label={s.title}>
              <div className="block-head">
                <Heading style={{ fontSize: level === 2 ? 15.5 : 14.5, fontWeight: 600 }}>
                  {s.title}
                </Heading>
                <span className="hint">
                  {updated ? `Aggiornata il ${formatDate(updated)}` : 'Nessun contenuto'}
                </span>
              </div>
              {s.items.map((i) => (
                <article key={i.id} style={{ marginTop: 12 }}>
                  <ItemHeading style={{ fontSize: 14.5, fontWeight: 600, margin: 0 }}>
                    {i.title}
                  </ItemHeading>
                  <p className="label">Aggiornato il {formatDate(i.updatedAt)}</p>
                  {i.body ? <p style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{i.body}</p> : null}
                  {i.url ? (
                    <p>
                      <a href={i.url} rel="noreferrer">
                        {i.url}
                      </a>
                    </p>
                  ) : null}
                  {i.files.map((f) => (
                    <p key={f.id}>
                      <a
                        href={apiUrl(`/public/schools/${encodeURIComponent(codice)}/files/${f.id}`)}
                      >
                        {f.filename}
                      </a>{' '}
                      <span className="label">
                        ({Math.max(1, Math.round(f.sizeBytes / 1024))} kB)
                      </span>
                    </p>
                  ))}
                </article>
              ))}
            </section>
          );
        })
      )}
    </main>
  );
}
