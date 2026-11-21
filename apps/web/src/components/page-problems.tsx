'use client';

import Link from 'next/link';

/**
 * What the 404 and error pages say (A11Y-2), in Italian with a way out: the same text inside the
 * register's frame (`app/(app)`) and outside it (`app/`), where they bring their own `<main>`.
 */
export function NotFoundText() {
  return (
    <>
      <h1 className="title">Pagina non trovata</h1>
      <p>
        Questo indirizzo non corrisponde a nessuna pagina del registro: forse è cambiato, o c’è un
        errore di battitura.
      </p>
      <p>
        <Link href="/">Vai alla pagina iniziale</Link>
      </p>
    </>
  );
}

export function ErrorText({ retry }: { retry: () => void }) {
  return (
    <>
      <h1 className="title">La pagina non si è aperta</h1>
      <p role="alert">
        Si è verificato un errore inatteso. Riprova; se succede ancora, avvisa la segreteria della
        scuola dicendo che cosa stavi facendo.
      </p>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn" onClick={() => retry()}>
          Riprova
        </button>
        <Link href="/">Vai alla pagina iniziale</Link>
      </div>
    </>
  );
}
