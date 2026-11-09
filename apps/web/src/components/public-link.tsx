'use client';

import { SchoolContextResponseSchema } from '@registro/contracts';
import Link from 'next/link';
import { useSession } from './session';
import { useToast } from './toast';
import { useLoad } from './use-load';

/**
 * The public page of the school (albo, Amministrazione trasparente, libri di testo, messe a disposizione), from its ministry code in
 * `GET /me/school`: the office opens it or copies the address for the school's website.
 */
export function PublicLink({ page }: { page: 'albo' | 'trasparenza' | 'libri' | 'mad' }) {
  const { call } = useSession();
  const toast = useToast();
  const { data } = useLoad(
    () => call('/me/school', { schema: SchoolContextResponseSchema }),
    [call],
  );
  if (!data?.ministryCode) return null;
  const path = `/scuole/${encodeURIComponent(data.ministryCode)}/${page}`;
  return (
    <div className="callout" style={{ marginTop: 20 }}>
      <div style={{ flex: 1 }}>
        Pagina pubblica, senza accesso:{' '}
        <Link href={path} target="_blank" rel="noopener">
          {path}
        </Link>
      </div>
      <button
        type="button"
        className="btn small line"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
            toast.ok('Collegamento copiato');
          } catch {
            toast.error(new Error('Non riesco a copiare: seleziona il collegamento e copialo.'));
          }
        }}
      >
        Copia il collegamento
      </button>
    </div>
  );
}
