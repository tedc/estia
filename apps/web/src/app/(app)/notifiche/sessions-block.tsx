'use client';

import { MySessionListSchema, SessionsClosedSchema } from '@registro/contracts';
import { useRouter } from 'next/navigation';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatInstant } from '@/lib/format';
import { clearSchoolId } from '@/lib/school';

const METHOD_LABELS: Record<string, string> = {
  password: 'password',
  spid: 'SPID',
  cie: 'CIE',
};

/** A short name of the browser and system from its user agent, never the whole string. */
function deviceName(userAgent: string | null): string {
  if (!userAgent) return 'Dispositivo sconosciuto';
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Firefox\//.test(userAgent)
      ? 'Firefox'
      : /Chrome\//.test(userAgent)
        ? 'Chrome'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : 'Browser';
  const system = /Android/.test(userAgent)
    ? 'Android'
    : /iPhone|iPad/.test(userAgent)
      ? 'iOS'
      : /Windows/.test(userAgent)
        ? 'Windows'
        : /Mac OS X/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : '';
  return system ? `${browser} su ${system}` : browser;
}

/**
 * Where I am signed in (SEC-5): one line per device, with when I signed in and when it was last
 * used, and «Esci da tutti i dispositivi» for a classroom PC or a phone left behind.
 */
export function SessionsBlock() {
  const { call } = useSession();
  const toast = useToast();
  const router = useRouter();
  const { data, error, reload } = useLoad(
    () => call('/me/sessions', { schema: MySessionListSchema }),
    [call],
  );
  const others = (data ?? []).filter((s) => !s.current).length;

  async function close(keepCurrent: boolean) {
    const ok = await toast.run(
      () =>
        call('/me/sessions/close', {
          method: 'POST',
          body: { keepCurrent },
          schema: SessionsClosedSchema,
        }),
      keepCurrent ? 'Sei uscito dagli altri dispositivi' : 'Sei uscito da tutti i dispositivi',
    );
    if (!ok) return;
    if (keepCurrent) void reload();
    else {
      clearSchoolId();
      router.replace('/accedi');
    }
  }

  return (
    <Block
      title="Dove sei entrato"
      hint="Se hai lasciato il registro aperto su un PC di classe o su un telefono, esci da qui"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <>
          <ul className="plain todo-list" style={{ marginTop: 12 }}>
            {data.map((s) => (
              <li key={s.id} className="todo">
                <div className="what">
                  {deviceName(s.userAgent)}
                  {s.current ? <span className="tag green">questo dispositivo</span> : null}
                  <small>
                    Entrato con {METHOD_LABELS[s.signInMethod] ?? s.signInMethod} il{' '}
                    {formatInstant(s.signedInAt)} · ultimo uso {formatInstant(s.lastUsedAt)}
                  </small>
                </div>
              </li>
            ))}
          </ul>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            {others > 0 ? (
              <button type="button" className="btn small line" onClick={() => void close(true)}>
                Esci dagli altri dispositivi
              </button>
            ) : null}
            <button type="button" className="btn small danger" onClick={() => void close(false)}>
              Esci da tutti i dispositivi
            </button>
          </div>
        </>
      )}
    </Block>
  );
}
