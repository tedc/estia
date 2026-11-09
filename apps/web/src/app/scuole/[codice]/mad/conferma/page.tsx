'use client';

import { SealCheckIcon } from '@phosphor-icons/react';
import { type ConfirmedMad, ConfirmedMadSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorNote, Loading } from '@/components/ui';
import { api, messageOf } from '@/lib/api';
import { formatDate, formatInstant } from '@/lib/format';

/**
 * The link of the confirmation e-mail (`?d=<offer>&t=<token>`): the offer is confirmed and
 * protocolled, and the page shows the protocol number. Opening it again shows the same receipt.
 */
export default function ConfirmMadPage() {
  const { codice } = useParams<{ codice: string }>();
  const [receipt, setReceipt] = useState<ConfirmedMad | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const id = query.get('d');
    const token = query.get('t');
    if (!id || !token) {
      setError('Il collegamento è incompleto: aprilo di nuovo dall’email della scuola.');
      return;
    }
    api(`/public/schools/${encodeURIComponent(codice)}/mad/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      body: { token },
      schema: ConfirmedMadSchema,
    })
      .then(setReceipt)
      .catch((e: unknown) => setError(messageOf(e)));
  }, [codice]);

  return (
    <main className="main" id="contenuto" style={{ maxWidth: 720, margin: '0 auto' }}>
      <header>
        <div className="head">
          <div>
            <h1 className="title">Conferma della messa a disposizione</h1>
          </div>
        </div>
      </header>
      {error ? (
        <ErrorNote error={error} />
      ) : !receipt ? (
        <Loading rows={2} />
      ) : (
        <div className="callout" role="status" style={{ marginTop: 20 }}>
          <SealCheckIcon size={22} aria-hidden="true" />
          <div>
            <strong>Messa a disposizione protocollata.</strong> Protocollo n.{' '}
            <span className="num">{receipt.protocolSignature}</span> del{' '}
            {formatInstant(receipt.registeredAt)}. Resta valida fino al{' '}
            {formatDate(receipt.retainUntil)}, poi i dati sono cancellati. Ti arriva anche un’email
            con il numero.
          </div>
        </div>
      )}
      <p className="label" style={{ marginTop: 16 }}>
        <Link href={`/scuole/${codice}/mad`}>Torna al modulo</Link>
      </p>
    </main>
  );
}
