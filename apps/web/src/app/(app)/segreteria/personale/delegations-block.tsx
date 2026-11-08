'use client';

import { HandshakeIcon } from '@phosphor-icons/react';
import {
  DelegationSettingsSchema,
  type PrincipalDelegation,
  PrincipalDelegationSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, ROLE_LABELS } from '@/lib/format';

const CAPABILITY_LABELS: Record<string, string> = {
  'staff_requests.decide_teachers': 'Decidere ferie e permessi dei docenti',
};

/**
 * The principal's dated delegations (PERS-5): given in writing, from a day to a day, to a person
 * the school allows in «Parametri»; revoked with a reason, never deleted. Only the principal gives
 * and revokes them; the presidenza reads them.
 */
export function DelegationsBlock() {
  const { call, can, directory } = useSession();
  const toast = useToast();
  const principal = can.roles.includes('principal');
  const { data, error, reload } = useLoad(
    () =>
      Promise.all([
        call('/principal-delegations', { schema: z.array(PrincipalDelegationSchema) }),
        call('/school/delegation-settings', { schema: DelegationSettingsSchema }),
      ]),
    [call],
  );
  const [revoking, setRevoking] = useState<PrincipalDelegation | null>(null);
  const [startsOn, setStartsOn] = useState<string | null>(null);
  const [endsOn, setEndsOn] = useState<string | null>(null);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={3} />;
  const [delegations, settings] = data;
  const roles: readonly string[] = settings.delegateRoles;
  // Who the school allows, as shown here; the API checks it again.
  const candidates = new Map<string, string>();
  for (const m of directory?.members ?? [])
    if (roles.includes(m.role)) candidates.set(m.userId, m.displayName);

  return (
    <Block
      title="Deleghe del dirigente"
      hint="Con date e numero di protocollo dell’atto; chi è delegato decide come il dirigente"
    >
      {delegations.length === 0 ? (
        <Empty title="Nessuna delega.">
          {principal
            ? 'Senza delega le domande dei docenti le decide il dirigente (o chi la scuola ha scelto in «Parametri»).'
            : 'Le deleghe le dà il dirigente scolastico.'}
        </Empty>
      ) : (
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">A chi</th>
                <th scope="col">Per</th>
                <th scope="col">Dal – al</th>
                <th scope="col">Protocollo</th>
                <th scope="col">Stato</th>
                {principal ? (
                  <th scope="col" className="r">
                    Revoca
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {delegations.map((d) => (
                <tr key={d.id}>
                  <th scope="row">{d.delegateName}</th>
                  <td>{CAPABILITY_LABELS[d.capability] ?? d.capability}</td>
                  <td className="num">
                    {formatDate(d.startsOn)} – {formatDate(d.endsOn)}
                  </td>
                  <td className="num">{d.protocolSignature ?? '—'}</td>
                  <td>
                    {d.cancellation ? (
                      <>
                        Revocata
                        <div className="label">{d.cancellation.reason}</div>
                      </>
                    ) : d.inForce ? (
                      <strong>In vigore</strong>
                    ) : (
                      'Non in vigore oggi'
                    )}
                  </td>
                  {principal ? (
                    <td className="r">
                      {d.cancellation ? null : (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Revoca la delega a ${d.delegateName}`}
                          onClick={() => setRevoking(d)}
                        >
                          Revoca
                        </button>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
      {principal ? (
        <form
          className="form"
          style={{ marginTop: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            const protocol = String(f.get('protocolSignature') ?? '').trim();
            const body = {
              delegateId: String(f.get('delegateId')),
              capability: String(f.get('capability')),
              startsOn,
              endsOn,
              ...(protocol ? { protocolSignature: protocol } : {}),
            };
            void (async () => {
              if (
                await toast.run(
                  () => call('/principal-delegations', { method: 'POST', body }),
                  'Delega registrata',
                )
              ) {
                form.reset();
                setStartsOn(null);
                setEndsOn(null);
                void reload();
              }
            })();
          }}
        >
          <fieldset className="field">
            <legend className="label">
              <HandshakeIcon aria-hidden="true" /> Nuova delega
            </legend>
            <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <SelectField
                label="A chi"
                name="delegateId"
                required
                options={[...candidates]}
                hint={`Tra: ${roles.map((r) => ROLE_LABELS[r] ?? r).join(', ')} (si cambia in «Parametri»).`}
              />
              <SelectField
                label="Per"
                name="capability"
                required
                defaultValue="staff_requests.decide_teachers"
                options={Object.entries(CAPABILITY_LABELS) as [string, string][]}
              />
              <DateField
                label="Dal"
                name="startsOn"
                required
                value={startsOn}
                onChange={setStartsOn}
              />
              <DateField label="Al" name="endsOn" required value={endsOn} onChange={setEndsOn} />
              <label className="field">
                Protocollo dell’atto{settings.protocolRequired ? '' : ' (facoltativo)'}
                <input
                  name="protocolSignature"
                  required={settings.protocolRequired}
                  maxLength={40}
                  placeholder="0000042/2026"
                />
              </label>
            </div>
          </fieldset>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={candidates.size === 0}
          >
            Delega
          </button>
        </form>
      ) : null}
      {revoking ? (
        <CancelDialog
          title={`Revoca la delega a ${revoking.delegateName}`}
          hint="Dalla revoca la delega non vale più; le decisioni già prese restano."
          confirm="Revoca la delega"
          onClose={() => setRevoking(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/principal-delegations/${revoking.id}/cancel`, {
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
    </Block>
  );
}
