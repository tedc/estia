'use client';

import { PublicTransparencySchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { ErrorNote, Loading } from '@/components/ui';
import { api, apiUrl, messageOf } from '@/lib/api';
import { formatDate, ROLE_LABELS, STAFF_ASSIGNMENT_KIND_LABELS } from '@/lib/format';

type Transparency = z.infer<typeof PublicTransparencySchema>;
type PublicOrganigram = NonNullable<Transparency['organigram']>;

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
      ) : data.sections.length === 0 && !data.organigram ? (
        <p className="empty">La scuola non ha ancora pubblicato le sezioni.</p>
      ) : (
        <>
          {data.organigram &&
          !data.sections.some((s) => s.slug === data.organigram?.sectionSlug) ? (
            <section className="block" aria-label="Organigramma">
              <div className="block-head">
                <h2 style={{ fontSize: 15.5, fontWeight: 600 }}>Organigramma</h2>
              </div>
              <Organigram chart={data.organigram} level={3} />
            </section>
          ) : null}
          {data.sections.map((s) => {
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
                {data.organigram?.sectionSlug === s.slug ? (
                  <Organigram chart={data.organigram} level={level === 2 ? 3 : 4} />
                ) : null}
                {s.items.map((i) => (
                  <article key={i.id} style={{ marginTop: 12 }}>
                    <ItemHeading style={{ fontSize: 15.5, fontWeight: 600, margin: 0 }}>
                      {i.title}
                    </ItemHeading>
                    <p className="label">Aggiornato il {formatDate(i.updatedAt)}</p>
                    {i.body ? (
                      <p style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{i.body}</p>
                    ) : null}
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
                          href={apiUrl(
                            `/public/schools/${encodeURIComponent(codice)}/files/${f.id}`,
                          )}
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
          })}
        </>
      )}
    </main>
  );
}

/**
 * The organigram the school publishes (ORG-2): the leadership and the assignments in course, by
 * kind, with names only.
 */
function Organigram({ chart, level }: { chart: PublicOrganigram; level: 3 | 4 }) {
  const Heading = level === 3 ? 'h3' : 'h4';
  const kinds = [...new Set(chart.assignments.map((a) => a.kind))];
  return (
    <article style={{ marginTop: 12 }} aria-label="Organigramma">
      <Heading style={{ fontSize: 15.5, fontWeight: 600, margin: 0 }}>
        Organigramma {chart.schoolYearLabel}
      </Heading>
      {chart.leadership.length === 0 && chart.assignments.length === 0 ? (
        <p className="empty">Nessun incarico pubblicato per quest’anno.</p>
      ) : (
        <table className="table" style={{ marginTop: 8 }}>
          <caption className="label" style={{ textAlign: 'left' }}>
            Incarichi in corso nell’anno scolastico {chart.schoolYearLabel}
          </caption>
          <thead>
            <tr>
              <th scope="col">Incarico</th>
              <th scope="col">Persona</th>
            </tr>
          </thead>
          <tbody>
            {chart.leadership.map((l) => (
              <tr key={`${l.role}-${l.displayName}`}>
                <td>{ROLE_LABELS[l.role] ?? l.role}</td>
                <th scope="row">{l.displayName}</th>
              </tr>
            ))}
            {kinds.flatMap((k) =>
              chart.assignments
                .filter((a) => a.kind === k)
                .map((a) => (
                  <tr key={`${k}-${a.title}-${a.displayName}-${a.className ?? ''}`}>
                    <td>
                      <span className="label">{STAFF_ASSIGNMENT_KIND_LABELS[k] ?? k}</span>
                      <br />
                      {a.title}
                      {a.className ? ` · ${a.className}` : ''}
                      {a.campusName ? ` · ${a.campusName}` : ''}
                    </td>
                    <th scope="row">{a.displayName}</th>
                  </tr>
                )),
            )}
          </tbody>
        </table>
      )}
    </article>
  );
}
