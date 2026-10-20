'use client';

import type { MeResponse } from '@registro/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { clearSchoolId } from '@/lib/school';

const METHOD_LABELS = { password: 'password', spid: 'SPID', cie: 'CIE' } as const;

export function Header({ me, schoolId }: { me: MeResponse; schoolId: string | null }) {
  const router = useRouter();
  const school = me.schools.find((s) => s.schoolId === schoolId);

  async function signOut() {
    await api('/api/auth/sign-out', { method: 'POST', body: {} }).catch(() => undefined);
    clearSchoolId();
    router.replace('/accedi');
  }

  return (
    <header className="header">
      <div>
        <Link href="/scuola">
          <strong>Registro</strong>
        </Link>
        {school ? <span className="muted"> · {school.schoolName}</span> : null}
      </div>
      <div className="row">
        <span className="muted">
          {me.user.displayName} (accesso con {METHOD_LABELS[me.signInMethod]})
        </span>
        {me.schools.length > 1 ? (
          <Link href="/" className="muted">
            Cambia scuola
          </Link>
        ) : null}
        <button type="button" className="secondary" onClick={signOut}>
          Esci
        </button>
      </div>
    </header>
  );
}
