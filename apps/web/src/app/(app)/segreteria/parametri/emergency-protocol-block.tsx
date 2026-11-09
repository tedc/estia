'use client';

import {
  EMERGENCY_NUMBERINGS,
  EMERGENCY_OPENER_ROLES,
  EmergencyProtocolSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ROLE_LABELS } from '@/lib/format';

const NUMBERING: Record<(typeof EMERGENCY_NUMBERINGS)[number], string> = {
  year: 'Una sola numerazione per tutto l’anno (E0000003/2026)',
  register: 'Ogni registro riparte da 1, con il suo numero (E2-0000001/2026)',
};

/**
 * The emergency protocol register (DPR 445/2000, art. 63): the prefix of its numbers, how it
 * numbers and who authorises it. The principal's choice, as responsible of the protocol service;
 * each register keeps the prefix and numbering it was opened with.
 */
export function EmergencyProtocolBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/emergency-protocol-settings', { schema: EmergencyProtocolSettingsSchema }),
    [call],
  );
  const [openers, setOpeners] = useState<string[]>([]);
  useEffect(() => {
    if (data) setOpeners([...data.openers]);
  }, [data]);
  const edit = can.roles.includes('principal');

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const body = {
      prefix: String(f.get('prefix') ?? '')
        .trim()
        .toUpperCase(),
      numbering: f.get('numbering'),
      openers: EMERGENCY_OPENER_ROLES.filter((r) => openers.includes(r)),
    };
    const ok = await toast.run(
      () => call('/school/emergency-protocol-settings', { method: 'POST', body }),
      'Scelte sul registro di emergenza salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Registro di protocollo di emergenza"
      hint="Quando il protocollo informatico non si può usare (DPR 445/2000, art. 63)"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : (
        <form
          key={JSON.stringify(data)}
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          <div className="form-row">
            <label className="field" style={{ flex: '0 1 160px' }}>
              Prefisso dei numeri
              <input
                name="prefix"
                required
                pattern="[A-Za-z][A-Za-z0-9]{0,5}"
                maxLength={6}
                defaultValue={data.prefix}
                disabled={!edit}
                aria-describedby="emergency-prefix-hint"
              />
            </label>
            <SelectField
              label="Numerazione"
              name="numbering"
              required
              options={EMERGENCY_NUMBERINGS.map((n) => [n, NUMBERING[n]] as const)}
              defaultValue={data.numbering}
              disabled={!edit}
            />
          </div>
          <p id="emergency-prefix-hint" className="label">
            Una lettera maiuscola, poi fino a cinque lettere o cifre: così un numero di emergenza
            non si confonde con uno ordinario.
          </p>
          <fieldset className="field" disabled={!edit}>
            <legend className="label">Chi autorizza, apre e chiude il registro di emergenza</legend>
            {EMERGENCY_OPENER_ROLES.map((role) => (
              <Checkbox
                key={role}
                checked={openers.includes(role)}
                onChange={(on) =>
                  setOpeners(on ? [...openers, role] : openers.filter((r) => r !== role))
                }
                disabled={!edit}
              >
                {ROLE_LABELS[role] ?? role}
              </Checkbox>
            ))}
            <p className="label">
              Almeno uno: il responsabile del servizio di protocollo indicato nel manuale di
              gestione.
            </p>
          </fieldset>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!edit || openers.length === 0}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
