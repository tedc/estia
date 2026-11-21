'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { AGID_PROCEDURE_URL, PublicFooter } from '@/components/accessibility-footer';

/**
 * Accessibility of the register, before a school is known (A11Y-16): each school publishes its
 * own statement on form.agid.gov.it and answers the reports of barriers; this page finds the
 * school by its codice meccanografico and leads to its page.
 */
export default function AccessibilityPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  function go(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code') ?? '')
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9]{4,16}$/.test(code)) {
      setError('Il codice meccanografico ha da 4 a 16 lettere e cifre, per esempio RMIS00100X.');
      return;
    }
    router.push(`/scuole/${code}/accessibilita#segnala`);
  }

  return (
    <>
      <main className="main" id="contenuto" style={{ maxWidth: 720, margin: '0 auto' }}>
        <h1 className="title">Accessibilità</h1>
        <p>
          Il registro è un servizio della tua scuola. Ogni scuola pubblica la sua{' '}
          <strong>dichiarazione di accessibilità</strong> sul sito dell’Agenzia per l’Italia
          digitale e risponde entro 30 giorni a chi segnala una barriera (Legge 4/2004).
        </p>
        <form className="form" onSubmit={go} noValidate method="post">
          <label className="field">
            Codice meccanografico della scuola
            <input
              name="code"
              required
              maxLength={16}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="code-hint"
              aria-invalid={error ? true : undefined}
              aria-errormessage={error ? 'code-error' : undefined}
            />
          </label>
          <p id="code-hint" className="label">
            Lo trovi sul sito della scuola e sulle sue comunicazioni.
          </p>
          {error ? (
            <p id="code-error" className="callout red" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn" style={{ width: 'fit-content' }}>
            Vai alla dichiarazione e alle segnalazioni
          </button>
        </form>
        <p>
          Se la scuola non risponde entro 30 giorni, o la risposta non ti soddisfa, puoi rivolgerti
          al Difensore civico per il digitale:{' '}
          <a href={AGID_PROCEDURE_URL}>procedura presso AgID</a>.
        </p>
      </main>
      <PublicFooter ministryCode={null} />
    </>
  );
}
