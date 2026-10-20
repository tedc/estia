'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSession } from '@/components/use-session';
import { ROLE_LABELS } from '@/lib/format';
import { saveSchoolId } from '@/lib/school';

/** School picker. With exactly one usable school it goes straight in. */
export default function HomePage() {
  const router = useRouter();
  const { me, error } = useSession({ needsSchool: false });
  const usable = me?.schools.filter((s) => s.effectiveRoles.length > 0) ?? [];

  useEffect(() => {
    if (me && usable.length === 1 && me.schools.length === 1) {
      saveSchoolId(usable[0]?.schoolId ?? '');
      router.replace('/scuola');
    }
  }, [me, usable, router]);

  function choose(schoolId: string) {
    saveSchoolId(schoolId);
    router.push('/scuola');
  }

  if (error)
    return (
      <main className="page">
        <p className="message error">{error}</p>
      </main>
    );
  if (!me)
    return (
      <main className="page">
        <p className="muted">Caricamento…</p>
      </main>
    );

  return (
    <main className="page" style={{ maxWidth: 720 }}>
      <h1 className="title">Scegli la scuola</h1>
      {me.schools.length === 0 ? (
        <p>Non hai ruoli in nessuna scuola. Rivolgiti alla segreteria.</p>
      ) : null}
      <div className="list" style={{ marginTop: 24 }}>
        {me.schools.map((school) => {
          const blocked = school.roles.filter((r) => !school.effectiveRoles.includes(r));
          return (
            <div
              key={school.schoolId}
              style={{
                padding: '18px 0',
                borderBottom: '1px solid var(--line)',
                display: 'grid',
                gap: 8,
              }}
            >
              <h2
                className="big"
                style={{ fontFamily: 'var(--serif)', fontWeight: 500, fontSize: 24 }}
              >
                {school.schoolName}
              </h2>
              <p>
                {school.effectiveRoles.length > 0
                  ? `Puoi agire come: ${school.effectiveRoles.map((r) => ROLE_LABELS[r]).join(', ')}.`
                  : 'Con questo accesso non puoi agire in questa scuola.'}
              </p>
              {blocked.length > 0 ? (
                <p className="muted">
                  Per agire come {blocked.map((r) => ROLE_LABELS[r]?.toLowerCase()).join(', ')}{' '}
                  entra con SPID o CIE.
                </p>
              ) : null}
              <button
                type="button"
                disabled={school.effectiveRoles.length === 0}
                onClick={() => choose(school.schoolId)}
              >
                Entra
              </button>
            </div>
          );
        })}
      </div>
    </main>
  );
}
