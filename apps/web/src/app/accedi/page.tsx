'use client';

import { SignInMethodsResponseSchema } from '@registro/contracts';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { BrandMark } from '@/components/brand-mark';
import { dropFromAddress, useHydrated } from '@/components/use-hydrated';
import { ApiRequestError, api, messageOf } from '@/lib/api';
import { returnTo } from '@/lib/return-to';

type Methods = { password: boolean; spid: boolean; cie: boolean };

export default function SignInPage() {
  const router = useRouter();
  const [methods, setMethods] = useState<Methods | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [secondStep, setSecondStep] = useState<'totp' | 'backup' | null>(null);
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
      const result = await api<{ twoFactorRedirect?: boolean }>('/api/auth/sign-in/email', {
        method: 'POST',
        body: { email: form.get('email'), password: form.get('password') },
      });
      // The second factor (SEC-4): the password was right, the code of the app comes next.
      if (result?.twoFactorRedirect) {
        setSecondStep('totp');
        setBusy(false);
        return;
      }
      router.replace(after);
    } catch (e) {
      // A password an office had chosen (SEC-2): only who typed it right is told so.
      setError(
        e instanceof ApiRequestError && e.status === 403
          ? 'Questa password l’aveva scelta la segreteria e non vale più: chiedi alla scuola un nuovo invito e scegline una tua.'
          : e instanceof ApiRequestError && e.status === 429
            ? // Too many attempts (SEC-3): the API says how long to wait. The limit per address
              // comes from Better Auth without the API's error format: say what it is.
              e.code === 'unexpected_error'
              ? 'Troppi accessi da questa rete in poco tempo: aspetta un minuto e riprova.'
              : messageOf(e)
            : 'Email o password non corretti. Controlla e riprova.',
      );
      setBusy(false);
    }
  }

  async function verifySecondFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code')).trim();
    setBusy(true);
    setError(null);
    try {
      await api(
        secondStep === 'totp'
          ? '/api/auth/two-factor/verify-totp'
          : '/api/auth/two-factor/verify-backup-code',
        { method: 'POST', body: { code: secondStep === 'totp' ? code.replace(/\s/g, '') : code } },
      );
      router.replace(after);
    } catch (e) {
      setError(
        e instanceof ApiRequestError && e.status === 401
          ? 'Il codice non è giusto o è scaduto. Riprova; dopo troppi tentativi rientra con la password.'
          : messageOf(e),
      );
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
        {secondStep ? (
          <form className="form" onSubmit={verifySecondFactor} key={secondStep}>
            <p>
              {secondStep === 'totp'
                ? 'Scrivi il codice di 6 cifre che mostra l’app di autenticazione.'
                : 'Scrivi uno dei codici di riserva: ognuno vale una volta sola.'}
            </p>
            <label className="field">
              {secondStep === 'totp' ? 'Codice dell’app' : 'Codice di riserva'}
              <input
                name="code"
                autoComplete="one-time-code"
                inputMode={secondStep === 'totp' ? 'numeric' : 'text'}
                required
                // biome-ignore lint/a11y/noAutofocus: the only field of the step just shown.
                autoFocus
              />
            </label>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Controllo…' : 'Entra'}
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setSecondStep(secondStep === 'totp' ? 'backup' : 'totp')}
            >
              {secondStep === 'totp'
                ? 'Non ho il telefono: uso un codice di riserva'
                : 'Uso il codice dell’app'}
            </button>
          </form>
        ) : null}
        {secondStep ? null : methods && (methods.spid || methods.cie) ? (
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
        {/* `.form` sets `display`, so the password form leaves the page during the code step. */}
        <form
          className="form"
          method="post"
          onSubmit={signInWithPassword}
          style={secondStep ? { display: 'none' } : undefined}
        >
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
