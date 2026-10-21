'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSession } from '@/components/session';
import { Empty } from '@/components/ui';

/** The family area opens on the first child (or on the student themselves). */
export default function FamilyHome() {
  const router = useRouter();
  const { myStudents } = useSession();
  const first = myStudents[0];
  useEffect(() => {
    if (first) router.replace(`/famiglia/${first.id}`);
  }, [first, router]);
  if (first) return null;
  return (
    <Empty title="Nessuno studente collegato al tuo accesso.">
      Chiedi alla segreteria di collegarti a tuo figlio con l’email della tua identità SPID o CIE.
    </Empty>
  );
}
