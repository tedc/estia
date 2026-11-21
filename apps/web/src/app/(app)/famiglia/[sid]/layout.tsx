'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useSession } from '@/components/session';
import { Empty, PageHead } from '@/components/ui';

/** Family and student pages: phone first, with a switch between children. */
export default function FamilyLayout({ children }: { children: ReactNode }) {
  const { sid } = useParams<{ sid: string }>();
  const pathname = usePathname();
  const { myStudents } = useSession();
  const current = myStudents.find((s) => s.id === sid);
  if (!current)
    return (
      <>
        <PageHead title="Studente non trovato" />
        <Empty title="Non è tra i tuoi figli.">
          Puoi vedere solo i tuoi figli, o te stesso. Sceglilo dal menu.
        </Empty>
      </>
    );
  const section = pathname.slice(`/famiglia/${sid}`.length);
  return (
    // The tab names the page, then whose it is: «Assenze · Luca | Estia» (A11Y-2).
    <div className="family" data-title-context={current.givenName}>
      {myStudents.length > 1 ? (
        <nav className="chooser" aria-label="Figli">
          {myStudents.map((s) => (
            <Link
              key={s.id}
              href={`/famiglia/${s.id}${section}`}
              className={`btn small ${s.id === sid ? '' : 'line'}`}
              aria-current={s.id === sid ? 'page' : undefined}
            >
              {s.givenName}
            </Link>
          ))}
        </nav>
      ) : null}
      {children}
    </div>
  );
}
