import type { ReactNode } from 'react';
import { PublicFooter } from '@/components/accessibility-footer';

/**
 * The sign-in ends with the accessibility links (A11Y-16), as every public page: no school is
 * known yet, so they lead to the register's page that finds the school by its code.
 */
export default function SignInLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <PublicFooter ministryCode={null} />
    </>
  );
}
