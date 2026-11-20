'use client';

import { SignInMethodsResponseSchema } from '@registro/contracts';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { BrandMark } from '@/components/brand-mark';
import { dropFromAddress, useHydrated } from '@/components/use-hydrated';
import { api, messageOf } from '@/lib/api';
import { returnTo } from '@/lib/return-to';

type Methods = { password: boolean; spid: boolean; cie: boolean };

export default function SignInPage() {
  const router = useRouter();
  const [methods, setMethods] = useState<Methods | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  // Where the person was going (`?dopo=`), read in an effect: no useSearchParams here.
  const [after, setAfter] = useState('/');
  useEffect(() => {
    dropFromAddress(['email', 'password']);
    setAfter(
      returnTo(new URLSearchParams(window.location.search).get('dopo'), window.location.origin),
    );
  }, []);

  useEffect(() => {
    api('/me/sign-in-methods', { schema: SignInMethodsResponseSchema })
      .then(setMethods)
      .catch((e: unknown) => setError(messageOf(e)));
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
      router.replace(after);
    } catch {
      setError('Email o password non corretti. Controlla e riprova.');
      setBusy(false);
    }
  }

  async function signInWithIdentity(provider: 'spid' | 'cie') {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ url?: string }>('/api/auth/sign-in/social', {
        method: 'POST',
        body: { provider, callbackURL: `${window.location.origin}${after}` },
      });
      if (result.url) window.location.assign(result.url);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <main className="signin">
      <div className="signin-card">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <BrandMark size={34} />
          <div>
            <h1 className="title">Estia</h1>
            <p className="label">Il registro elettronico della scuola</p>
          </div>
        </div>
        {error ? (
          <p className="callout red" role="alert">
            {error}
          </p>
        ) : null}
        {methods && (methods.spid || methods.cie) ? (
          <div className="stack tight">
            {methods.spid ? (
              <button
                type="button"
                className="idp-btn"
                disabled={busy}
                onClick={() => signInWithIdentity('spid')}
              >
                <Image src="/spid.svg" alt="" width={26} height={26} unoptimized />
                Entra con SPID
              </button>
            ) : null}
            {methods.cie ? (
              <button
                type="button"
                className="idp-btn"
                disabled={busy}
                onClick={() => signInWithIdentity('cie')}
              >
                <Image src="/cie.svg" alt="" width={26} height={26} unoptimized />
                Entra con CIE
              </button>
            ) : null}
            <p className="divider">personale della scuola</p>
          </div>
        ) : null}
        <form className="form" method="post" onSubmit={signInWithPassword}>
          <label className="field">
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label className="field">
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              minLength={12}
            />
          </label>
          <button type="submit" className="btn" disabled={busy || !hydrated}>
            {busy ? 'Accesso in corso…' : 'Accedi'}
          </button>
        </form>
        <p className="label">
          Genitori e studenti entrano con SPID o CIE: la password serve solo al personale.
        </p>
      </div>
    </main>
  );
}
