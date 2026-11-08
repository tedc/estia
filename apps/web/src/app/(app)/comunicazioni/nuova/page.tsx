'use client';

import { CommunicationSettingsSchema, PublishedCommunicationSchema } from '@registro/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { AudienceFields, type AudienceScope, audienceOf } from '@/components/audience';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const SCOPES: AudienceScope[] = ['class', 'school', 'campus', 'people'];

/** Writes a communication to a class, a plesso, the whole school or named people, with read receipts. */
export default function NewCommunicationPage() {
  const router = useRouter();
  const { call, can } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // The school chooses who publishes to each scope (CONF-4): the office always may, the rest of
  // the staff sees the scopes whose rule is not reserved to the administration. The API still
  // decides (`mayPublish`) and says why when the person is not the one the rule names.
  const {
    data: settings,
    error,
    reload,
  } = useLoad(
    () =>
      can.office
        ? Promise.resolve(null)
        : call('/school/communication-settings', { schema: CommunicationSettingsSchema }),
    [call, can.office],
  );
  const scopes = can.office ? SCOPES : SCOPES.filter((s) => settings && settings[s] !== 'admin');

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
        {error ? (
          <ErrorNote error={error} retry={reload} />
        ) : !can.office && !settings ? (
          <Loading />
        ) : scopes.length === 0 ? (
          <p className="label">
            Nella tua scuola le comunicazioni le pubblicano la presidenza e la segreteria.
          </p>
        ) : (
          <AudienceFields scopes={scopes} />
        )}
        <label className="field">
          Titolo
          <input name="title" required minLength={3} maxLength={200} />
        </label>
        <label className="field">
          Testo
          <textarea name="body" required maxLength={20000} style={{ minHeight: 220 }} />
        </label>
        <div className="actions">
          <button type="submit" className="btn accent" disabled={busy || scopes.length === 0}>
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
