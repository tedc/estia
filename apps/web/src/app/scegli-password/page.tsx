'use client';

import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { dropFromAddress, useHydrated } from '@/components/use-hydrated';
import { ApiRequestError, api, messageOf } from '@/lib/api';

const EXPIRED =
  'Il link dell’invito è scaduto o è già stato usato. Chiedi alla segreteria un nuovo invito.';

/**
 * Where the link of the invitation lands (`?token=…`): the person chooses their password, then
 * signs in. The token leaves the address bar as soon as the server answered.
 */
export default function ChoosePasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const hydrated = useHydrated();

  useEffect(() => {
    dropFromAddress(['password', 'repeat']);
    const params = new URLSearchParams(window.location.search);
    // Better Auth sends here `?error=INVALID_TOKEN` when the link no longer works.
    if (params.get('error')) setError(EXPIRED);
    setToken(params.get('token') ?? '');
  }, []);

  async function choose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get('password'));
    if (newPassword !== form.get('repeat')) {
      setError('Le due password non coincidono. Scrivile di nuovo.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/api/auth/reset-password', { method: 'POST', body: { token, newPassword } });
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiRequestError && e.status === 400 ? EXPIRED : messageOf(e));
    } finally {
      window.history.replaceState(null, '', window.location.pathname);
      setBusy(false);
    }
  }

  return (
    <main className="signin">
      <div className="signin-card">
        <div>
          <h1 className="title">Scegli la password</h1>
          <p className="label">La userai per entrare nel registro con la tua email.</p>
        </div>
        {error ? (
          <p className="callout red" role="alert">
            {error}
          </p>
        ) : null}
        {done ? (
          <>
            <p className="callout" role="status">
              Password salvata. Ora puoi entrare.
            </p>
            <Link className="btn" href="/accedi">
              Accedi
            </Link>
          </>
        ) : token === '' && !error ? (
          <p className="callout red" role="alert">
            Questa pagina si apre dal link dell’invito ricevuto per email.
          </p>
        ) : token && error !== EXPIRED ? (
          <form className="form" method="post" onSubmit={choose}>
            <label className="field">
              Nuova password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                aria-describedby="password-hint"
              />
            </label>
            <label className="field">
              Ripeti la password
              <input
                name="repeat"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
              />
            </label>
            <p className="label" id="password-hint">
              Almeno 12 caratteri. Una frase che ricordi va benissimo.
            </p>
            <button type="submit" className="btn" disabled={busy || !hydrated}>
              {busy ? 'Salvo…' : 'Salva la password'}
            </button>
          </form>
        ) : null}
      </div>
    </main>
  );
}
