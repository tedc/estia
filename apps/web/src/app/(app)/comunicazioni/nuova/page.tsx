'use client';

import { PublishedCommunicationSchema } from '@registro/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { AudienceFields, audienceOf } from '@/components/audience';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { PageHead } from '@/components/ui';

/** Writes a communication to a class, a plesso, the whole school or named people, with read receipts. */
export default function NewCommunicationPage() {
  const router = useRouter();
  const { call, can } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const audience = audienceOf(f);
    setBusy(true);
    try {
      const result = await call('/communications', {
        method: 'POST',
        schema: PublishedCommunicationSchema,
        body: {
          title: String(f.get('title')).trim(),
          body: String(f.get('body')).trim(),
          audience,
        },
      });
      toast.ok(`Inviata a ${result.recipientCount} persone`);
      router.push(`/comunicazioni/${result.id}`);
    } catch (err) {
      toast.error(err);
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead
        crumbs={<Link href="/comunicazioni">Comunicazioni</Link>}
        title="Nuova comunicazione"
      />
      <form className="form" style={{ maxWidth: 720, marginTop: 20 }} onSubmit={publish}>
        <AudienceFields scopes={can.office ? ['class', 'school', 'campus', 'people'] : ['class']} />
        <label className="field">
          Titolo
          <input name="title" required minLength={3} maxLength={200} />
        </label>
        <label className="field">
          Testo
          <textarea name="body" required maxLength={20000} style={{ minHeight: 220 }} />
        </label>
        <div className="actions">
          <button type="submit" className="btn accent" disabled={busy}>
            {busy ? 'Invio…' : 'Invia'}
          </button>
          <Link href="/comunicazioni" className="btn ghost">
            Annulla
          </Link>
        </div>
        <p className="label">
          Ogni destinatario conferma la presa visione: vedi chi l’ha letta e chi no dalla
          comunicazione.
        </p>
      </form>
    </>
  );
}
