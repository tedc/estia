'use client';

import { SignInMethodsResponseSchema } from '@registro/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Message } from '@/components/message';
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
    <div className="cover-page">
      <div className="cover-art" aria-hidden="true">
        <div className="cover-label">
          <h1>Registro</h1>
          <p>Il registro elettronico della scuola, per docenti, famiglie e studenti.</p>
        </div>
      </div>
      <main className="cover-form">
        <h2 style={{ fontSize: '1.6rem' }}>Accedi</h2>
        <Message kind="error" text={error} />
        {methods && (methods.spid || methods.cie) ? (
          <div className="stack">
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
          </div>
        ) : null}
        <form className="stack" onSubmit={signInWithPassword} aria-labelledby="staff-title">
          <h3 id="staff-title">Personale della scuola</h3>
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
        <p className="muted">Genitori e studenti entrano con SPID o CIE.</p>
      </main>
    </div>
  );
}
