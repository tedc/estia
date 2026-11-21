'use client';

/**
 * The failure of the root layout itself (A11Y-2): its own document, so its own language, title
 * and a little style; the register's style sheets may be what failed.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="it">
      <body
        style={{
          fontFamily: 'system-ui, sans-serif',
          margin: 0,
          padding: 24,
          lineHeight: 1.5,
          color: '#14161b',
          background: '#ffffff',
        }}
      >
        <title>Errore | Estia</title>
        <main id="contenuto" style={{ maxWidth: 560, margin: '10vh auto' }}>
          <h1>Il registro non si è aperto</h1>
          <p role="alert">
            Si è verificato un errore inatteso. Riprova tra poco; se succede ancora, avvisa la
            segreteria della scuola.
          </p>
          <p style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{ font: 'inherit', padding: '6px 14px' }}
            >
              Riprova
            </button>
            <a href="/" style={{ color: '#1d4ed8' }}>
              Vai alla pagina iniziale
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
