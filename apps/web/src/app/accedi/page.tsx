'use client';

import { SignInMethodsResponseSchema } from '@registro/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { api } from '@/lib/api';

type Methods = { password: boolean; spid: boolean; cie: boolean };

export default function SignInPage() {
  const router = useRouter();
  const [methods, setMethods] = useState<Methods | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/me/sign-in-methods', { schema: SignInMethodsResponseSchema })
      .then(setMethods)
      .catch((e: Error) => setError(e.message));
  }, []);

  async function signInWithPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api('/api/auth/sign-in/email', {
        method: 'POST',
        body: { email: form.get('email'), password: form.get('password') },
      });
      router.replace('/');
    } catch {
      setError('Email o password non corretti.');
    } finally {
      setBusy(false);
    }
  }

  async function signInWithIdentity(provider: 'spid' | 'cie') {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ url?: string }>('/api/auth/sign-in/social', {
        method: 'POST',
        body: { provider, callbackURL: `${window.location.origin}/` },
      });
      if (result.url) window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Accesso non riuscito.');
      setBusy(false);
    }
  }

  return (
    <main className="signin">
      <div className="signin-card">
        <div>
          <h1 className="title" style={{ fontSize: 40 }}>
            Registro
          </h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Il registro elettronico della scuola.
          </p>
        </div>
        {error ? (
          <p className="message error" role="alert">
            {error}
          </p>
        ) : null}
        {methods && (methods.spid || methods.cie) ? (
          <div style={{ display: 'grid', gap: 8 }}>
            {methods.spid ? (
              <button
                type="button"
                className="identity"
                disabled={busy}
                onClick={() => signInWithIdentity('spid')}
              >
                Entra con SPID
              </button>
            ) : null}
            {methods.cie ? (
              <button
                type="button"
                className="identity"
                disabled={busy}
                onClick={() => signInWithIdentity('cie')}
              >
                Entra con CIE
              </button>
            ) : null}
            <p className="divider">personale della scuola</p>
          </div>
        ) : null}
        <form style={{ display: 'grid', gap: 14 }} onSubmit={signInWithPassword}>
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              minLength={12}
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? 'Accesso in corso…' : 'Accedi'}
          </button>
        </form>
        <p className="muted" style={{ fontSize: 13 }}>
          Genitori e studenti entrano con SPID o CIE.
        </p>
      </div>
    </main>
  );
}
