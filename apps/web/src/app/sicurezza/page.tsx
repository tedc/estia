'use client';

import {
  type MeResponse,
  MeResponseSchema,
  SecondFactorEnrollmentLinkSchema,
  SecondFactorQrSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Loading } from '@/components/ui';
import { ApiRequestError, api, messageOf } from '@/lib/api';
import { QR_QUIET_ZONE, qrPath } from '@/lib/qr';

const WRONG_PASSWORD = 'La password non è giusta. Riprova.';
const WRONG_CODE = 'Il codice non è giusto o è scaduto: scrivi quello che l’app mostra adesso.';

type Setup = { uri: string; secret: string; qrRows: string[]; backupCodes: string[] };

/**
 * The second factor of the personnel (SEC-4): an authenticator app (codes of six digits that
 * change every 30 seconds) with recovery codes for when the phone is lost. Outside the school
 * pages on purpose: who has no second factor yet must reach it even when the school asks for it.
 */
export default function SecurityPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  // The password alone does not bind an app: a link by email comes first (SEC-4).
  const [needsLink, setNeedsLink] = useState(false);

  const load = useCallback(() => {
    api('/me', { schema: MeResponseSchema })
      .then(setMe)
      .catch((e: unknown) => {
        if (e instanceof ApiRequestError && e.status === 401)
          router.replace('/accedi?dopo=/sicurezza');
        else setError(messageOf(e));
      });
  }, [router]);
  useEffect(load, [load]);

  async function attempt(work: () => Promise<void>, wrong: string, onRefused?: () => void) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (e) {
      if (onRefused && e instanceof ApiRequestError && e.status === 403) {
        onRefused();
        return;
      }
      setError(
        e instanceof ApiRequestError && (e.status === 400 || e.status === 401)
          ? wrong
          : messageOf(e),
      );
    } finally {
      setBusy(false);
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    void attempt(
      async () => {
        const result = await api<{ totpURI: string; backupCodes: string[] }>(
          '/api/auth/two-factor/enable',
          { method: 'POST', body: { password } },
        );
        const qr = await api('/me/second-factor/qr', {
          method: 'POST',
          body: { uri: result.totpURI },
          schema: SecondFactorQrSchema,
        });
        setSetup({
          uri: result.totpURI,
          secret: new URL(result.totpURI).searchParams.get('secret') ?? '',
          qrRows: qr.qrRows,
          backupCodes: result.backupCodes,
        });
      },
      WRONG_PASSWORD,
      () => setNeedsLink(true),
    );
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code')).replace(/\s/g, '');
    void attempt(async () => {
      await api('/api/auth/two-factor/verify-totp', { method: 'POST', body: { code } });
      setCodes(setup?.backupCodes ?? null);
      setSetup(null);
      setNotice('Secondo fattore attivo. Conserva i codici di riserva qui sotto.');
      load();
    }, WRONG_CODE);
  }

  function askLink() {
    void attempt(async () => {
      const result = await api('/me/second-factor/enrollment-link', {
        method: 'POST',
        body: {},
        schema: SecondFactorEnrollmentLinkSchema,
      });
      setNotice(
        result.queued
          ? 'Ti abbiamo mandato un collegamento per email: scegli la password da lì, poi rientra e attiva l’app.'
          : 'Un collegamento è già in partenza verso la tua email: controlla la posta.',
      );
    }, WRONG_PASSWORD);
  }

  // A session that entered without the code (opened before the app was on) changes nothing.
  const enteredWithoutCode = () =>
    setError('Questa sessione è entrata senza il codice dell’app: esci e rientra con il codice.');

  function disable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    void attempt(
      async () => {
        await api('/api/auth/two-factor/disable', { method: 'POST', body: { password } });
        setCodes(null);
        setNotice('Secondo fattore spento. La scuola può chiederlo per il tuo ruolo.');
        load();
      },
      WRONG_PASSWORD,
      enteredWithoutCode,
    );
  }

  function regenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    void attempt(
      async () => {
        const result = await api<{ backupCodes: string[] }>(
          '/api/auth/two-factor/generate-backup-codes',
          { method: 'POST', body: { password } },
        );
        setCodes(result.backupCodes);
        setNotice('Nuovi codici di riserva: quelli di prima non valgono più.');
      },
      WRONG_PASSWORD,
      enteredWithoutCode,
    );
  }

  if (!me && !error)
    return (
      <main className="signin">
        <Loading text="Apro la sicurezza dell’accesso…" rows={3} />
      </main>
    );

  const enabled = me?.secondFactor?.enabled ?? false;
  const size = (setup?.qrRows.length ?? 0) + 2 * QR_QUIET_ZONE;

  return (
    <main className="signin">
      <div className="signin-card" style={{ width: 'min(560px, 100%)' }}>
        <div>
          <h1 className="title">Sicurezza dell’accesso</h1>
          <p className="label">
            Dopo la password, un codice dall’app di autenticazione del telefono (per esempio
            FreeOTP, Aegis, Google o Microsoft Authenticator). Chi entra con SPID o CIE non deve
            fare niente: hanno già due fattori.
          </p>
        </div>
        {error ? (
          <p className="callout red" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="callout" role="status">
            {notice}
          </p>
        ) : null}

        {me ? (
          <p>
            Stato: <strong>{enabled ? 'secondo fattore attivo' : 'solo password'}</strong>
            {me.signInMethod !== 'password' ? ' (ora sei entrato con SPID o CIE)' : ''}.
          </p>
        ) : null}

        {me && enabled && !me.secondFactor?.used && me.signInMethod === 'password' ? (
          <div className="callout" role="status">
            <p>
              Questa sessione è entrata senza il codice: esci e rientra, l’accesso te lo chiede.
            </p>
            <button
              type="button"
              className="btn line"
              style={{ marginTop: 8 }}
              onClick={async () => {
                await api('/api/auth/sign-out', { method: 'POST', body: {} }).catch(
                  () => undefined,
                );
                router.replace('/accedi');
              }}
            >
              Esci e rientra
            </button>
          </div>
        ) : null}

        {needsLink ? (
          <div className="callout" role="status">
            <p>
              Con la sola password non si collega un’app: chi l’avesse rubata collegherebbe il suo
              telefono. Ti mandiamo un collegamento alla tua email; dopo aver scelto la password da
              lì, rientra e attiva l’app. Se entri con SPID o CIE puoi attivarla subito.
            </p>
            <button
              type="button"
              className="btn line"
              style={{ marginTop: 8 }}
              disabled={busy}
              onClick={askLink}
            >
              Mandami il collegamento per email
            </button>
          </div>
        ) : null}

        {setup ? (
          <section className="stack" aria-labelledby="setup-title">
            <h2 id="setup-title" style={{ fontSize: 17, fontWeight: 600 }}>
              1. Inquadra il codice con l’app
            </h2>
            {setup.qrRows.length ? (
              <svg
                role="img"
                aria-label="Codice QR per l’app di autenticazione"
                viewBox={`0 0 ${size} ${size}`}
                width={200}
                height={200}
                style={{ background: '#fff' }}
              >
                <path d={qrPath(setup.qrRows)} fill="#000" />
              </svg>
            ) : null}
            <p className="label">
              Se non puoi inquadrarlo, scrivi nell’app questa chiave:{' '}
              <code style={{ wordBreak: 'break-all' }}>{setup.secret}</code>
            </p>
            <h2 style={{ fontSize: 17, fontWeight: 600 }}>2. Scrivi il codice che l’app mostra</h2>
            <form className="form" onSubmit={confirm}>
              <label className="field">
                Codice di 6 cifre
                <input
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9 ]{6,7}"
                  required
                />
              </label>
              <button type="submit" className="btn" disabled={busy}>
                Conferma e attiva
              </button>
            </form>
          </section>
        ) : null}

        {codes ? (
          <section className="stack" aria-labelledby="codes-title">
            <h2 id="codes-title" style={{ fontSize: 17, fontWeight: 600 }}>
              Codici di riserva
            </h2>
            <p className="label">
              Ognuno vale una volta sola, al posto del codice dell’app se perdi il telefono.
              Stampali o scrivili e tienili in un posto sicuro: non li vedrai più.
            </p>
            <ol className="num" style={{ columns: 2, paddingLeft: 24 }}>
              {codes.map((code) => (
                <li key={code}>
                  <code>{code}</code>
                </li>
              ))}
            </ol>
            <button type="button" className="btn line" onClick={() => window.print()}>
              Stampa i codici
            </button>
          </section>
        ) : null}

        {me && !enabled && !setup ? (
          <form className="form" onSubmit={start}>
            <label className="field">
              La tua password, per attivarlo
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            <button type="submit" className="btn" disabled={busy}>
              Attiva il secondo fattore
            </button>
          </form>
        ) : null}

        {me && enabled && !setup ? (
          <>
            <form className="form" onSubmit={regenerate}>
              <label className="field">
                La tua password, per nuovi codici di riserva
                <input name="password" type="password" autoComplete="current-password" required />
              </label>
              <button type="submit" className="btn line" disabled={busy}>
                Crea nuovi codici di riserva
              </button>
            </form>
            <form className="form" onSubmit={disable}>
              <label className="field">
                La tua password, per spegnerlo
                <input name="password" type="password" autoComplete="current-password" required />
              </label>
              <button type="submit" className="btn danger" disabled={busy}>
                Spegni il secondo fattore
              </button>
            </form>
          </>
        ) : null}

        <Link href="/" className="btn ghost">
          Torna al registro
        </Link>
      </div>
    </main>
  );
}
