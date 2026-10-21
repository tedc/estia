'use client';

import { PickupDelegationSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, todayIso } from '@/lib/format';

/**
 * Who may pick the child up from school besides the parents: the delegation is given with SPID
 * or CIE, no paper form; it can be revoked at any time.
 */
export default function FamilyDelegationsPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [revoking, setRevoking] = useState<string | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/students/${sid}/pickup-delegations`, { schema: z.array(PickupDelegationSchema) }),
    [call, sid],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const live = data.filter((d) => !d.cancellation && (!d.validTo || d.validTo >= today));
  return (
    <>
      <h1 className="title">Deleghe al ritiro</h1>
      <p className="subtitle">Chi può ritirare tuo figlio da scuola, oltre ai genitori.</p>
      {live.length === 0 ? (
        <Empty title="Nessuna delega.">Aggiungi una persona qui sotto.</Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 12 }}>
          {live.map((d) => (
            <li key={d.id} className="todo">
              <div className="what">
                {d.delegateName}
                <small>
                  {d.identityDocument}. Dal {formatDate(d.validFrom)}
                  {d.validTo ? ` al ${formatDate(d.validTo)}` : ''}
                </small>
              </div>
              <button
                type="button"
                className="btn small ghost"
                aria-label={`Revoca la delega di ${d.delegateName}`}
                onClick={() => setRevoking(d.id)}
              >
                Revoca
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="form card"
        style={{ padding: 16, marginTop: 20 }}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          const validTo = String(f.get('validTo') ?? '');
          if (
            await toast.run(
              () =>
                call(`/students/${sid}/pickup-delegations`, {
                  method: 'POST',
                  body: {
                    delegateName: String(f.get('delegateName')).trim(),
                    identityDocument: String(f.get('identityDocument')).trim(),
                    validFrom: String(f.get('validFrom')),
                    ...(validTo ? { validTo } : {}),
                  },
                }),
              'Delega registrata',
            )
          ) {
            form.reset();
            void reload();
          }
        }}
      >
        <h2 className="label" style={{ fontWeight: 600 }}>
          Nuova delega
        </h2>
        <label className="field">
          Nome e cognome
          <input name="delegateName" required minLength={3} maxLength={200} />
        </label>
        <label className="field">
          Documento di riconoscimento (tipo e numero)
          <input name="identityDocument" required minLength={3} maxLength={200} />
        </label>
        <div className="form-row">
          <label className="field">
            Dal
            <input type="date" name="validFrom" required defaultValue={today} min={today} />
          </label>
          <label className="field">
            Al (facoltativo)
            <input type="date" name="validTo" min={today} />
          </label>
        </div>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Delega
        </button>
        <p className="label">
          Firmi con il tuo accesso SPID o CIE: la scuola non chiede il modulo.
        </p>
      </form>
      {revoking ? (
        <CancelDialog
          title="Revoca la delega"
          confirm="Revoca"
          onClose={() => setRevoking(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/pickup-delegations/${revoking}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Delega revocata',
              )
            ) {
              setRevoking(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
