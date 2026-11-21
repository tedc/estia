'use client';

import { SubmittedAccessibilityReportSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { usePublicAccessibility } from '@/components/accessibility-footer';
import { ErrorNote, Loading } from '@/components/ui';
import { api, messageOf } from '@/lib/api';
import { formatInstant } from '@/lib/format';

/**
 * The accessibility of a school (A11Y-16, Legge 4/2004), for everyone, signed in or not: its
 * statement on form.agid.gov.it, the form to report a barrier (answered within 30 days) and the
 * procedure at AgID. The page where the barrier was found comes from `?pagina=`.
 */
export default function SchoolAccessibilityPage() {
  const { codice } = useParams<{ codice: string }>();
  const links = usePublicAccessibility(codice);
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ answerBy: string } | null>(null);
  useEffect(() => {
    setFrom(new URLSearchParams(window.location.search).get('pagina') ?? '');
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await api(
        `/public/schools/${encodeURIComponent(codice)}/accessibility/reports`,
        {
          method: 'POST',
          body: {
            body: String(f.get('body') ?? ''),
            contactEmail: String(f.get('contactEmail') ?? '') || null,
            page: String(f.get('page') ?? '') || null,
            website: String(f.get('website') ?? '') || null,
          },
          schema: SubmittedAccessibilityReportSchema,
        },
      );
      setSent(result);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="main" id="contenuto" style={{ maxWidth: 760, margin: '0 auto' }}>
      <header>
        <div className="crumbs">{links ? links.school.name : 'Scuola'}</div>
        <h1 className="title">Accessibilità</h1>
        <p className="subtitle">
          {links
            ? `${links.school.name}, codice ${links.school.ministryCode}`
            : 'Dichiarazione e segnalazioni'}
        </p>
      </header>
      {!links ? (
        <Loading rows={3} />
      ) : (
        <>
          <section aria-labelledby="dichiarazione" style={{ marginTop: 16 }}>
            <h2 id="dichiarazione">Dichiarazione di accessibilità</h2>
            {links.statementUrl ? (
              <p>
                La scuola pubblica la sua dichiarazione sul sito dell’Agenzia per l’Italia digitale:{' '}
                <a href={links.statementUrl} rel="noopener">
                  leggi la dichiarazione di accessibilità
                </a>
                .
              </p>
            ) : (
              <p className="callout accent">
                La scuola non ha ancora collegato qui la sua dichiarazione di accessibilità. Puoi
                comunque segnalare un problema con il modulo qui sotto.
              </p>
            )}
          </section>
          <section aria-labelledby="segnala" style={{ marginTop: 24 }}>
            <h2 id="segnala">Segnala un problema di accessibilità</h2>
            <p>
              Scrivi che cosa non sei riuscito a fare e dove. La scuola risponde entro{' '}
              {links.responseDays} giorni
              {links.contactEmail ? (
                <>
                  {' '}
                  (puoi scrivere anche a{' '}
                  <a href={`mailto:${links.contactEmail}`}>{links.contactEmail}</a>)
                </>
              ) : null}
              .
            </p>
            {sent ? (
              <p className="callout green" role="status">
                Segnalazione inviata. La scuola risponde entro il {formatInstant(sent.answerBy)}.
              </p>
            ) : (
              <form className="form" onSubmit={submit} method="post">
                <label className="field">
                  Che cosa non hai potuto fare
                  <textarea name="body" required maxLength={4000} rows={5} />
                </label>
                <label className="field">
                  Pagina in cui è successo (facoltativo)
                  <input name="page" maxLength={300} defaultValue={from} key={from} />
                </label>
                <label className="field">
                  La tua email, per la risposta (facoltativo)
                  <input name="contactEmail" type="email" maxLength={200} autoComplete="email" />
                </label>
                {/* Hidden to people: robots fill it in. */}
                <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}>
                  <label>
                    Sito web
                    <input name="website" tabIndex={-1} autoComplete="off" />
                  </label>
                </div>
                {error ? <ErrorNote error={error} /> : null}
                <button
                  type="submit"
                  className="btn accent"
                  disabled={busy}
                  style={{ width: 'fit-content' }}
                >
                  {busy ? 'Invio in corso…' : 'Invia la segnalazione'}
                </button>
              </form>
            )}
          </section>
          <section aria-labelledby="procedura" style={{ marginTop: 24 }}>
            <h2 id="procedura">Se la risposta non arriva</h2>
            <p>
              Se la scuola non risponde entro {links.responseDays} giorni, o la risposta non ti
              soddisfa, puoi rivolgerti al Difensore civico per il digitale (art. 17, comma
              1-quater, del Codice dell’amministrazione digitale):{' '}
              <a href={links.agidProcedureUrl} rel="noopener">
                procedura presso AgID
              </a>
              .
            </p>
          </section>
        </>
      )}
    </main>
  );
}
