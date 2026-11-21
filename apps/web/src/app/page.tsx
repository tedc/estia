'use client';

import {
  type Invitation,
  InvitationSchema,
  type MeResponse,
  MeResponseSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Loading } from '@/components/ui';
import { ApiRequestError, api, messageOf } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/format';
import { returnTo } from '@/lib/return-to';
import { abilitiesOf, homeOf } from '@/lib/roles';
import { saveSchoolId } from '@/lib/school';

/**
 * School picker. With exactly one usable school and no invitation it goes straight to the
 * person's home, or to the page that sent here (`?dopo=`). A school that added a person with an account elsewhere waits for their answer
 * (SEC-8): the invitations come first.
 */
export default function HomePage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Where to go once a school is chosen: the page that asked (`?dopo=`), else the home. */
  const next = useCallback((home: string) => {
    const dopo = new URLSearchParams(window.location.search).get('dopo');
    const target = returnTo(dopo, window.location.origin);
    return dopo && target !== '/' ? target : home;
  }, []);

  const load = useCallback(
    (redirect: boolean) =>
      Promise.all([
        api('/me', { schema: MeResponseSchema }),
        api('/me/invitations', { schema: z.array(InvitationSchema) }),
      ])
        .then(([loaded, waiting]) => {
          const usable = loaded.schools.filter((s) => s.effectiveRoles.length > 0);
          const only = usable[0];
          if (redirect && only && loaded.schools.length === 1 && waiting.length === 0) {
            saveSchoolId(only.schoolId);
            router.replace(next(homeOf(abilitiesOf(only.effectiveRoles))));
            return;
          }
          setInvitations(waiting);
          setMe(loaded);
        })
        .catch((e: unknown) => {
          if (e instanceof ApiRequestError && e.status === 401) router.replace('/accedi');
          else setError(messageOf(e));
        }),
    [router, next],
  );

  useEffect(() => {
    void load(true);
  }, [load]);

  async function answer(invitation: Invitation, choice: 'accept' | 'decline') {
    setBusy(true);
    try {
      await api(`/me/invitations/${invitation.membershipId}/${choice}`, {
        method: 'POST',
        body: {},
      });
      await load(false);
    } catch (e: unknown) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  function choose(school: MeResponse['schools'][number]) {
    saveSchoolId(school.schoolId);
    router.push(next(homeOf(abilitiesOf(school.effectiveRoles))));
  }

  if (error)
    return (
      <main className="signin">
        <div className="signin-card">
          <h1 className="title">Scegli la scuola</h1>
          <p className="callout red" role="alert">
            {error}
          </p>
        </div>
      </main>
    );
  if (!me)
    return (
      <main className="signin">
        <h1 className="sr-only">Scegli la scuola</h1>
        <Loading text="Apro il registro…" rows={3} />
      </main>
    );

  return (
    <main className="signin">
      <div className="signin-card" style={{ width: 'min(560px, 100%)' }}>
        <h1 className="title">Scegli la scuola</h1>
        {invitations.length > 0 ? (
          <section aria-labelledby="invitations-title" style={{ marginBottom: 16 }}>
            <h2 id="invitations-title" style={{ fontSize: 17, fontWeight: 600 }}>
              Inviti da accettare
            </h2>
            <p className="label" style={{ marginTop: 4 }}>
              Una scuola ti ha aggiunto con la tua email. Il ruolo vale solo se lo accetti; se non
              conosci la scuola, rifiuta.
            </p>
            <ul className="plain stack">
              {invitations.map((invitation) => (
                <li key={invitation.membershipId} className="card">
                  <p>
                    <strong>{invitation.schoolName}</strong>:{' '}
                    {ROLE_LABELS[invitation.role]?.toLowerCase() ?? invitation.role}
                  </p>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn accent"
                      disabled={busy}
                      onClick={() => void answer(invitation, 'accept')}
                    >
                      Accetta
                    </button>
                    <button
                      type="button"
                      className="btn line"
                      disabled={busy}
                      onClick={() => void answer(invitation, 'decline')}
                    >
                      Rifiuta
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {me.schools.length === 0 && invitations.length === 0 ? (
          <p>
            Non hai ruoli in nessuna scuola. Chiedi alla segreteria di aggiungerti con l’email{' '}
            <strong>{me.user.email}</strong>.
          </p>
        ) : null}
        <ul className="plain stack">
          {me.schools.map((school) => {
            const blocked = school.roles.filter((r) => !school.effectiveRoles.includes(r));
            return (
              <li key={school.schoolId} className="card">
                <h2 style={{ fontSize: 17, fontWeight: 600 }}>{school.schoolName}</h2>
                <p className="label" style={{ marginTop: 4 }}>
                  {school.effectiveRoles.length > 0
                    ? `Entri come ${school.effectiveRoles.map((r) => ROLE_LABELS[r]?.toLowerCase()).join(', ')}.`
                    : 'Con questo accesso non puoi agire in questa scuola.'}
                  {blocked.length > 0
                    ? school.secondFactorMissing
                      ? ` Per agire come ${blocked.map((r) => ROLE_LABELS[r]?.toLowerCase()).join(', ')} la scuola chiede il secondo fattore: attivalo, oppure entra con SPID o CIE.`
                      : ` Per agire come ${blocked.map((r) => ROLE_LABELS[r]?.toLowerCase()).join(', ')} entra con SPID o CIE.`
                    : ''}
                </p>
                {school.secondFactorMissing ? (
                  <Link className="btn line" href="/sicurezza" style={{ marginTop: 10 }}>
                    {me.secondFactor?.enabled
                      ? 'Rientra con il codice'
                      : 'Attiva il secondo fattore'}
                  </Link>
                ) : null}
                <button
                  type="button"
                  className="btn"
                  style={{ marginTop: 10 }}
                  disabled={school.effectiveRoles.length === 0}
                  onClick={() => choose(school)}
                >
                  Entra
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
