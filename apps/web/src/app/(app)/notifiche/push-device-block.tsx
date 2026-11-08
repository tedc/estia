'use client';

import { BellRingingIcon, BellSlashIcon } from '@phosphor-icons/react';
import { PushSubscriptionsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Support = 'checking' | 'yes' | 'no';

/** The server key, base64url, as `applicationServerKey` wants it. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/**
 * Push on this browser (NOT-3): turned on here, with the browser's permission, and saved through
 * the API; turned off here too. The other browsers of the person are only counted.
 */
export function PushDeviceBlock() {
  const { call } = useSession();
  const toast = useToast();
  const [support, setSupport] = useState<Support>('checking');
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, error, reload } = useLoad(
    () => call('/me/push-subscriptions', { schema: PushSubscriptionsSchema }),
    [call],
  );

  useEffect(() => {
    const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setSupport(ok ? 'yes' : 'no');
    if (ok)
      void currentSubscription()
        .then((s) => setEndpoint(s?.endpoint ?? null))
        .catch(() => setEndpoint(null));
  }, []);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data || support === 'checking') return <Loading rows={2} />;
  const here = endpoint !== null && data.subscriptions.some((s) => s.endpoint === endpoint);
  const elsewhere = data.subscriptions.filter((s) => s.endpoint !== endpoint).length;

  async function turnOn(publicKey: string) {
    setBusy(true);
    const ok = await toast.run(async () => {
      if ((await Notification.requestPermission()) !== 'granted')
        throw new Error(
          'Il browser non ha dato il permesso: consentilo nelle impostazioni del sito e riprova.',
        );
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(publicKey),
        }));
      const json = subscription.toJSON();
      await call('/me/push-subscriptions', {
        method: 'POST',
        body: { endpoint: json.endpoint, keys: json.keys },
      });
      setEndpoint(subscription.endpoint);
    }, 'Notifiche push attive su questo dispositivo');
    setBusy(false);
    if (ok) void reload();
  }

  async function turnOff() {
    setBusy(true);
    const ok = await toast.run(async () => {
      const subscription = await currentSubscription();
      if (subscription) {
        await call('/me/push-subscriptions/remove', {
          method: 'POST',
          body: { endpoint: subscription.endpoint },
        });
        await subscription.unsubscribe();
      }
      setEndpoint(null);
    }, 'Notifiche push spente su questo dispositivo');
    setBusy(false);
    if (ok) void reload();
  }

  return (
    <Block
      title="Notifiche push su questo dispositivo"
      hint="Le notifiche dicono solo che c’è una novità, mai il voto, il nome o il testo: per leggerla accedi al registro"
    >
      <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
        {!data.publicKey ? (
          <p className="label">
            Le notifiche push non sono ancora attive su questo registro: per ora arrivano solo le
            email. Chiedi alla segreteria.
          </p>
        ) : support === 'no' ? (
          <p className="label">
            Questo browser non riceve notifiche push. Sul telefono aggiungi il registro alla
            schermata Home e aprilo da lì, oppure usa un browser aggiornato.
          </p>
        ) : here ? (
          <>
            <p>
              <span className="tag green">Attive</span> Questo dispositivo riceve le notifiche push.
            </p>
            <button
              type="button"
              className="btn line small"
              style={{ width: 'fit-content' }}
              disabled={busy}
              onClick={() => void turnOff()}
            >
              <BellSlashIcon aria-hidden="true" /> Spegni su questo dispositivo
            </button>
          </>
        ) : (
          <>
            <p>
              <span className="tag ink">Spente</span> Questo dispositivo non riceve notifiche push.
            </p>
            <button
              type="button"
              className="btn accent small"
              style={{ width: 'fit-content' }}
              disabled={busy}
              onClick={() => void turnOn(data.publicKey as string)}
            >
              <BellRingingIcon aria-hidden="true" /> Attiva su questo dispositivo
            </button>
          </>
        )}
        {elsewhere > 0 ? (
          <p className="label">
            {elsewhere === 1
              ? 'Le ricevi anche su un altro dispositivo.'
              : `Le ricevi anche su altri ${elsewhere} dispositivi.`}{' '}
            Per spegnerle, apri questa pagina da lì.
          </p>
        ) : null}
      </div>
    </Block>
  );
}
