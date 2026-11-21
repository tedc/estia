'use client';

import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { PublicFooter } from '@/components/accessibility-footer';

/** Every public page of a school ends with its accessibility links (A11Y-16). */
export default function PublicSchoolLayout({ children }: { children: ReactNode }) {
  const { codice } = useParams<{ codice: string }>();
  return (
    <>
      {children}
      <PublicFooter ministryCode={codice} />
    </>
  );
}
