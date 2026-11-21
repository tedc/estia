'use client';

import { AccessibilityLinksSchema } from '@registro/contracts';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { api } from '@/lib/api';

export type AccessibilityLinks = z.infer<typeof AccessibilityLinksSchema>;

/**
 * The procedure at AgID for an answer missing or wrong after 30 days: the same address the API
 * gives (`AGID_PROCEDURE_URL` of the domain), here for the sign-in, where no school is known yet.
 */
export const AGID_PROCEDURE_URL = 'https://difensore.agid.gov.it/';

/** The page of a school about accessibility: its statement, the form to report, the 30 days. */
export function accessibilityPageOf(ministryCode: string, from?: string | null): string {
  const page = `/scuole/${encodeURIComponent(ministryCode)}/accessibilita`;
  return from ? `${page}?pagina=${encodeURIComponent(from)}#segnala` : `${page}#segnala`;
}

/**
 * The three links every page of the register has in the same place (A11Y-16, Legge 4/2004): the
 * school's accessibility statement, the form to report a barrier, the procedure at AgID. Without
 * a school (the sign-in) they lead to the register's page that finds the school by its code.
 */
export function AccessibilityLinksNav({
  links,
  className = 'a11y-links',
}: {
  links: AccessibilityLinks | null;
  className?: string;
}) {
  const pathname = usePathname();
  const code = links?.school.ministryCode;
  const statement = links?.statementUrl ?? (code ? accessibilityPageOf(code) : '/accessibilita');
  const report = code ? accessibilityPageOf(code, pathname) : '/accessibilita#segnala';
  const external = statement.startsWith('https://');
  return (
    <nav aria-label="Accessibilità" className={className}>
      <ul className="plain">
        <li>
          {external ? (
            <a href={statement} rel="noopener">
              Dichiarazione di accessibilità
            </a>
          ) : (
            <Link href={statement}>Dichiarazione di accessibilità</Link>
          )}
        </li>
        <li>
          <Link href={report}>Segnala un problema di accessibilità</Link>
        </li>
        <li>
          <a href={links?.agidProcedureUrl ?? AGID_PROCEDURE_URL} rel="noopener">
            Procedura presso AgID
          </a>
        </li>
      </ul>
    </nav>
  );
}

/** The links of a school by its codice meccanografico, without signing in; null until known. */
export function usePublicAccessibility(ministryCode: string | null): AccessibilityLinks | null {
  const [links, setLinks] = useState<AccessibilityLinks | null>(null);
  useEffect(() => {
    if (!ministryCode) return;
    api(`/public/schools/${encodeURIComponent(ministryCode)}/accessibility`, {
      schema: AccessibilityLinksSchema,
    })
      .then(setLinks)
      // A school that does not exist still gets the links of the register's page.
      .catch(() => setLinks(null));
  }, [ministryCode]);
  return links;
}

/** The foot of a public page or of the sign-in, outside the content: a `contentinfo` landmark. */
export function PublicFooter({ ministryCode }: { ministryCode: string | null }) {
  const links = usePublicAccessibility(ministryCode);
  return (
    <footer className="public-foot">
      <AccessibilityLinksNav links={links} />
    </footer>
  );
}
