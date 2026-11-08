'use client';

import { ATA_ROLES, StaffDeciderSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ROLE_LABELS } from '@/lib/format';

type Ata = 'dsga' | 'principal';
type Teachers = 'principal' | 'deputy';

/**
 * Who decides the requests of ferie and permits (CONF-1): a choice of the school, changed by the
 * presidenza. A request already submitted keeps who it was waiting for.
 */
export function StaffDecidersBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/staff-decider-settings', { schema: StaffDeciderSettingsSchema }),
    [call],
  );
  const [ata, setAta] = useState<Ata>('dsga');
  const [roles, setRoles] = useState<string[]>([]);
  useEffect(() => {
    if (!data) return;
    setAta(data.ata);
    setRoles([...data.dsgaRoles]);
  }, [data]);
  // Only the principal delegates (D.Lgs. 165/2001, art. 25, c. 5); the API checks it too.
  const edit = can.roles.includes('principal');

  return (
    <Block
      title="Chi decide ferie e permessi"
      hint="Le domande già presentate restano a chi le doveva decidere"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body = {
              ata,
              teachers: String(f.get('teachers')) as Teachers,
              // Kept even when the principal decides: they come back if the DSGA does again.
              dsgaRoles: ATA_ROLES.filter((r) => roles.includes(r)),
            };
            void (async () => {
              if (
                await toast.run(
                  () => call('/school/staff-decider-settings', { method: 'POST', body }),
                  'Scelta salvata',
                )
              )
                void reload();
            })();
          }}
        >
          <SelectField<Teachers>
            label="Domande dei docenti"
            name="teachers"
            disabled={!edit}
            defaultValue={data.teachers}
            options={[
              ['principal', 'Il dirigente scolastico'],
              ['deputy', 'Il vicario, su delega del dirigente'],
            ]}
            hint="Il dirigente può sempre decidere anche quelle delegate; il vicario non decide le proprie."
          />
          <SelectField<Ata>
            label="Domande del personale ATA"
            name="ata"
            disabled={!edit}
            value={ata}
            onChange={setAta}
            options={[
              ['dsga', 'Il DSGA'],
              ['principal', 'Il dirigente scolastico, sentito il DSGA'],
            ]}
          />
          <fieldset className="field" disabled={!edit || ata !== 'dsga'}>
            <legend className="label">Profili ATA che passano dal DSGA</legend>
            {ATA_ROLES.map((role) => (
              <Checkbox
                key={role}
                checked={roles.includes(role)}
                onChange={(on) => setRoles(on ? [...roles, role] : roles.filter((r) => r !== role))}
                disabled={!edit || ata !== 'dsga'}
              >
                {ROLE_LABELS[role] ?? role}
              </Checkbox>
            ))}
            <p className="label">
              {ata === 'dsga'
                ? 'Gli altri profili ATA li decide il dirigente.'
                : 'Il dirigente decide per tutto il personale ATA.'}
            </p>
          </fieldset>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!edit}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
