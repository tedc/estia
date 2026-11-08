'use client';

import { BooksIcon } from '@phosphor-icons/react';
import { type PublicTextbooks, PublicTextbooksSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { ErrorNote, Loading, Scroll } from '@/components/ui';
import { api, messageOf } from '@/lib/api';
import { ADOPTION_KIND_LABELS, euro } from '@/lib/format';

/**
 * The adopted books of a school by class, for everyone, without signing in (TXT-4): only what
 * the teachers' board approved, with prices and recommended books as the school chose.
 */
export default function PublicTextbooksPage() {
  const { codice } = useParams<{ codice: string }>();
  const [yearId, setYearId] = useState<string | null>(null);
  const [data, setData] = useState<PublicTextbooks | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    const query = yearId ? `?schoolYearId=${encodeURIComponent(yearId)}` : '';
    api(`/public/schools/${encodeURIComponent(codice)}/textbooks${query}`, {
      schema: PublicTextbooksSchema,
    })
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => setError(messageOf(e)));
  }, [codice, yearId]);

  const yearLabel = data?.years.find((y) => y.id === data.schoolYearId)?.label;

  return (
    <main className="main" id="contenuto" style={{ maxWidth: 1100, margin: '0 auto' }}>
      <header>
        <div className="crumbs">
          {data ? data.school.name : 'Scuola'} ·{' '}
          <Link href={`/scuole/${codice}/albo`}>Albo online</Link> ·{' '}
          <Link href={`/scuole/${codice}/trasparenza`}>Amministrazione trasparente</Link>
        </div>
        <div className="head">
          <div>
            <h1 className="title">Libri di testo</h1>
            <p className="subtitle">
              {data
                ? `${data.school.name}, codice ${data.school.ministryCode}${yearLabel ? `, anno scolastico ${yearLabel}` : ''}`
                : 'Libri adottati dal collegio dei docenti, per classe'}
            </p>
          </div>
          {data && data.years.length > 1 ? (
            <SelectField
              className="compact inline-label"
              label="Anno scolastico"
              value={data.schoolYearId ?? ''}
              onChange={setYearId}
              options={data.years.map((y) => [y.id, y.label] as const)}
            />
          ) : null}
        </div>
      </header>
      {error ? (
        <ErrorNote error={error} />
      ) : !data ? (
        <Loading />
      ) : !data.published ? (
        <p className="empty">
          La scuola non pubblica qui gli elenchi dei libri di testo: chiedili alla segreteria.
        </p>
      ) : data.classes.length === 0 ? (
        <p className="empty">
          Nessun libro adottato da mostrare: gli elenchi compaiono dopo la delibera del collegio dei
          docenti.
        </p>
      ) : (
        data.classes.map((c) => {
          const name = `Classe ${c.level}ª ${c.section}${c.courseName ? `, ${c.courseName}` : ''}`;
          return (
            <section
              key={`${c.level}${c.section}${c.courseName ?? ''}`}
              className="block"
              aria-label={name}
            >
              <div className="block-head">
                <h2
                  style={{
                    fontSize: 15.5,
                    fontWeight: 600,
                    display: 'flex',
                    gap: 8,
                    alignItems: 'center',
                  }}
                >
                  <BooksIcon size={18} aria-hidden="true" />
                  {name}
                </h2>
                {c.totalCents !== null ? (
                  <span className="hint">Libri obbligatori: {euro(c.totalCents)}</span>
                ) : null}
              </div>
              <Scroll>
                <table className="table">
                  <caption className="sr-only">Libri della {name}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Materia</th>
                      <th scope="col">Libro</th>
                      <th scope="col">ISBN</th>
                      <th scope="col">Uso</th>
                      {data.showPrices ? (
                        <th scope="col" className="r">
                          Prezzo
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {c.books.map((b) => (
                      <tr key={`${b.isbn}-${b.subjectName}`}>
                        <th scope="row">{b.subjectName}</th>
                        <td>
                          {b.title}
                          <div className="label">
                            {b.authors}, {b.publisher}. {ADOPTION_KIND_LABELS[b.kind] ?? b.kind}
                          </div>
                        </td>
                        <td className="num">{b.isbn}</td>
                        <td>
                          {b.required ? (
                            <span className="tag ink">Obbligatorio</span>
                          ) : (
                            <span className="tag">Consigliato</span>
                          )}
                        </td>
                        {data.showPrices ? (
                          <td className="r num">
                            {b.priceCents !== null ? euro(b.priceCents) : '–'}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            </section>
          );
        })
      )}
    </main>
  );
}
