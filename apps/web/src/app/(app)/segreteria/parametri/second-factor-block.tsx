'use client';

import { SecondFactorSettingsSchema } from '@registro/contracts';
import type { FormEvent } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ROLE_LABELS } from '@/lib/format';

/** Families and students sign in with SPID or CIE, which already have two factors. */
const WITHOUT_PASSWORD = new Set(['guardian', 'student']);

/**
 * The second factor (SEC-4): for which roles the school asks the code of an authenticator app
 * after the password. The presidenza and the offices at first; SPID and CIE need nothing more.
 */
export function SecondFactorBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/second-factor-settings', { schema: SecondFactorSettingsSchema }),
    [call],
  );
  if (!can.presidenza) return null;
  const roles = Object.keys(ROLE_LABELS).filter((r) => !WITHOUT_PASSWORD.has(r));

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const requiredFor = roles.filter((r) => f.get(`sf-${r}`) === 'on');
    const ok = await toast.run(
      () => call('/school/second-factor-settings', { method: 'POST', body: { requiredFor } }),
      'Secondo fattore: scelte salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Secondo fattore dopo la password"
      hint="Chi entra con SPID o CIE non deve aggiungere niente; gli altri attivano l’app da «Sicurezza»"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form key={JSON.stringify(data)} className="form" style={{ marginTop: 12 }} onSubmit={save}>
          <fieldset>
            <legend className="label">
              Ruoli che con la password devono scrivere anche il codice dell’app
            </legend>
            {roles.map((r) => (
              <Checkbox
                key={r}
                name={`sf-${r}`}
                defaultChecked={data.requiredFor.includes(r as never)}
              >
                {ROLE_LABELS[r]}
                {data.defaultFor?.includes(r as never) ? ' (consigliato)' : ''}
              </Checkbox>
            ))}
          </fieldset>
          <p className="label">
            Senza il codice, chi ha uno di questi ruoli entra solo con gli altri suoi ruoli (per
            esempio come docente). Il codice si attiva dal profilo, con i codici di riserva per
            quando si perde il telefono.
          </p>
          <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
