'use client';

import { PublishedCommunicationSchema } from '@registro/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { PageHead } from '@/components/ui';
import { ROLE_LABELS } from '@/lib/format';

type Scope = 'class' | 'school' | 'people';

/** Writes a communication to a class, the whole school or named people, with read receipts. */
export default function NewCommunicationPage() {
  const router = useRouter();
  const { call, can, myClasses, directory } = useSession();
  const toast = useToast();
  const [scope, setScope] = useState<Scope>('class');
  const [busy, setBusy] = useState(false);

  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const audience =
      scope === 'class'
        ? {
            scope,
            classGroupId: String(f.get('classGroupId')),
            include: f.getAll('include').map(String),
          }
        : scope === 'school'
          ? { scope, roles: f.getAll('roles').map(String) }
          : { scope, userIds: f.getAll('userIds').map(String) };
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

  const classes = can.office ? (directory?.classes ?? []) : myClasses;
  return (
    <>
      <PageHead
        crumbs={<Link href="/comunicazioni">Comunicazioni</Link>}
        title="Nuova comunicazione"
      />
      <form className="form" style={{ maxWidth: 720, marginTop: 20 }} onSubmit={publish}>
        <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>
            A chi
          </legend>
          {(
            [
              ['class', 'Una classe'],
              ...(can.office ? [['school', 'Tutta la scuola']] : []),
              ...(can.office ? [['people', 'Persone scelte']] : []),
            ] as [Scope, string][]
          ).map(([k, v]) => (
            <label key={k} className="check">
              <input
                type="radio"
                name="scope"
                value={k}
                checked={scope === k}
                onChange={() => setScope(k)}
              />{' '}
              {v}
            </label>
          ))}
        </fieldset>
        {scope === 'class' ? (
          <div className="form-row">
            <label className="field">
              Classe
              <select name="classGroupId" required>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <fieldset
              className="actions"
              style={{ border: 0, padding: 0, margin: 0, flex: '2 1 280px' }}
            >
              <legend className="label" style={{ marginBottom: 6 }}>
                Destinatari della classe
              </legend>
              <label className="check">
                <input type="checkbox" name="include" value="guardians" defaultChecked /> Famiglie
              </label>
              <label className="check">
                <input type="checkbox" name="include" value="students" /> Studenti
              </label>
              <label className="check">
                <input type="checkbox" name="include" value="teachers" /> Docenti
              </label>
            </fieldset>
          </div>
        ) : null}
        {scope === 'school' ? (
          <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label" style={{ marginBottom: 6 }}>
              Ruoli
            </legend>
            {Object.entries(ROLE_LABELS).map(([k, v]) => (
              <label key={k} className="check">
                <input type="checkbox" name="roles" value={k} defaultChecked={k === 'teacher'} />{' '}
                {v}
              </label>
            ))}
          </fieldset>
        ) : null}
        {scope === 'people' ? (
          <label className="field">
            Persone (tieni premuto Ctrl o ⌘ per sceglierne più d’una)
            <select name="userIds" multiple size={8} required>
              {(directory?.members ?? []).map((m) => (
                <option key={m.membershipId} value={m.userId}>
                  {m.displayName} ({ROLE_LABELS[m.role]?.toLowerCase()})
                </option>
              ))}
            </select>
          </label>
        ) : null}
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
