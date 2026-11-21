'use client';

import { type MeResponse, MeResponseSchema } from '@registro/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loading } from '@/components/ui';
import { ApiRequestError, api, messageOf } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/format';
import { abilitiesOf, homeOf } from '@/lib/roles';
import { saveSchoolId } from '@/lib/school';

/** School picker. With exactly one usable school it goes straight to the person's home. */
export default function HomePage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api('/me', { schema: MeResponseSchema })
      .then((loaded) => {
        const usable = loaded.schools.filter((s) => s.effectiveRoles.length > 0);
        const only = usable[0];
        if (only && loaded.schools.length === 1) {
          saveSchoolId(only.schoolId);
          router.replace(homeOf(abilitiesOf(only.effectiveRoles)));
          return;
        }
        setMe(loaded);
      })
      .catch((e: unknown) => {
        if (e instanceof ApiRequestError && e.status === 401) router.replace('/accedi');
        else setError(messageOf(e));
      });
  }, [router]);

  function choose(school: MeResponse['schools'][number]) {
    saveSchoolId(school.schoolId);
    router.push(homeOf(abilitiesOf(school.effectiveRoles)));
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
        {me.schools.length === 0 ? (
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
                    ? ` Per agire come ${blocked.map((r) => ROLE_LABELS[r]?.toLowerCase()).join(', ')} entra con SPID o CIE.`
                    : ''}
                </p>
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
