'use client';

import { FileTextIcon, PrinterIcon } from '@phosphor-icons/react';
import { FamilyActSettingsSchema, PickupDelegationSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { FamilyFormPage } from '@/components/family-forms';
import { DateField } from '@/components/fields';
import { PrintSheet, printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, todayIso } from '@/lib/format';

/**
 * Who may pick the child up from school besides the parents (HYB-5): as the school chooses, the
 * delegation is given here with SPID or CIE, or on the paper form that the family prints, signs
 * and hands in with the copy of the delegate's document; it can be revoked at any time.
 */
export default function FamilyDelegationsPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call, myStudents, school } = useSession();
  const toast = useToast();
  const today = todayIso();
  const student = myStudents.find((s) => s.id === sid);
  const [revoking, setRevoking] = useState<string | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [delegations, settings] = await Promise.all([
      call(`/students/${sid}/pickup-delegations`, { schema: z.array(PickupDelegationSchema) }),
      call(`/students/${sid}/family-act-settings`, { schema: FamilyActSettingsSchema }),
    ]);
    return { delegations, channel: settings.pickupDelegation };
  }, [call, sid]);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const live = data.delegations.filter(
    (d) => !d.cancellation && (!d.validTo || d.validTo >= today),
  );
  const inRegister = data.channel !== 'paper';
  const onPaper = data.channel !== 'register';
  return (
    <>
      <h1 className="title">Deleghe al ritiro</h1>
      <p className="subtitle">Chi può ritirare tuo figlio da scuola, oltre ai genitori.</p>
      {live.length === 0 ? (
        <Empty title="Nessuna delega.">
          {inRegister
            ? 'Aggiungi una persona qui sotto.'
            : 'Stampa il modulo, firmalo e consegnalo in segreteria.'}
        </Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 12 }}>
          {live.map((d) => (
            <li key={d.id} className="todo">
              <div className="what">
                {d.delegateName}
                <small>
                  {d.identityDocument}. Dal {formatDate(d.validFrom)}
                  {d.validTo ? ` al ${formatDate(d.validTo)}` : ''}
                  {d.paper
                    ? `. Modulo di carta firmato il ${formatDate(d.paper.signedOn)}`
                    : '. Delega data nel registro'}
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
      {inRegister ? (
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
            <DateField label="Dal" name="validFrom" required defaultValue={today} min={today} />
            <DateField label="Al (facoltativo)" name="validTo" min={today} />
          </div>
          <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
            Delega
          </button>
          <p className="label">
            Firmi con il tuo accesso SPID o CIE
            {onPaper
              ? ', oppure con il modulo di carta qui sotto.'
              : ': la scuola non chiede il modulo.'}
          </p>
        </form>
      ) : null}
      {onPaper ? (
        <div className="card" style={{ padding: 16, marginTop: 20 }}>
          <h2 className="label" style={{ fontWeight: 600 }}>
            <FileTextIcon aria-hidden /> Modulo di carta
          </h2>
          <p>
            Stampa il modulo, compilalo, firmalo e consegnalo in segreteria con la copia del
            documento della persona delegata. La segreteria lo registra: lo vedrai in questo elenco.
          </p>
          <button type="button" className="btn line" onClick={printSheet}>
            <PrinterIcon aria-hidden /> Stampa il modulo
          </button>
        </div>
      ) : null}
      <PrintSheet>
        <FamilyFormPage
          form="pickup_delegation"
          school={school.schoolName}
          student={student ? `${student.givenName} ${student.familyName}` : ''}
          className={student?.className ?? null}
        />
      </PrintSheet>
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
