'use client';

import { DELEGATE_ROLES, DelegationSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ROLE_LABELS } from '@/lib/format';

/**
 * The principal's dated delegations (PERS-5): to whom the principal may give one and whether the
 * act must carry its protocol number. The principal's own choice; the delegations themselves are
 * given in «Ferie e permessi».
 */
export function DelegationSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/delegation-settings', { schema: DelegationSettingsSchema }),
    [call],
  );
  const [roles, setRoles] = useState<string[]>([]);
  const [protocol, setProtocol] = useState(false);
  useEffect(() => {
    if (!data) return;
    setRoles([...data.delegateRoles]);
    setProtocol(data.protocolRequired);
  }, [data]);
  const edit = can.roles.includes('principal');

  return (
    <Block
      title="Deleghe del dirigente"
      hint="A chi il dirigente può delegare, con date, la decisione delle domande dei docenti"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            const body = {
              delegateRoles: DELEGATE_ROLES.filter((r) => roles.includes(r)),
              protocolRequired: protocol,
            };
            void (async () => {
              if (
                await toast.run(
                  () => call('/school/delegation-settings', { method: 'POST', body }),
                  'Scelta salvata',
                )
              )
                void reload();
            })();
          }}
        >
          <fieldset className="field" disabled={!edit}>
            <legend className="label">Chi può ricevere una delega</legend>
            {DELEGATE_ROLES.map((role) => (
              <Checkbox
                key={role}
                checked={roles.includes(role)}
                onChange={(on) => setRoles(on ? [...roles, role] : roles.filter((r) => r !== role))}
                disabled={!edit}
              >
                {ROLE_LABELS[role] ?? role}
              </Checkbox>
            ))}
            <p className="label">Almeno uno. Il dirigente resta libero di decidere anche lui.</p>
          </fieldset>
          <Checkbox checked={protocol} onChange={setProtocol} disabled={!edit}>
            L’atto di delega deve avere il numero di protocollo
          </Checkbox>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!edit || roles.length === 0}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
