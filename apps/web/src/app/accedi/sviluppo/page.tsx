'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

/**
 * Development only: enters with a simulated SPID session made by `pnpm demo:school`, since
 * there is no identity provider on a laptop. The production build shows nothing here.
 */
export default function DevSignInPage() {
  const router = useRouter();
  const [message, setMessage] = useState('Entro…');

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') {
      setMessage('Pagina disponibile solo in sviluppo.');
      return;
    }
    const token = window.location.hash.slice(1);
    if (!token) {
      setMessage('Manca la sessione: usa il collegamento stampato da pnpm demo:school.');
      return;
    }
    // biome-ignore lint/suspicious/noDocumentCookie: development-only shortcut, see above.
    document.cookie = `better-auth.session_token=${token}; path=/; SameSite=Lax`;
    router.replace('/');
  }, [router]);

  return (
    <main className="signin">
      <p className="muted" role="status">
        {message}
      </p>
    </main>
  );
}
