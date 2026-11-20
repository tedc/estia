'use client';

import { RoleSchema, SessionSettingsSchema } from '@registro/contracts';
import type { FormEvent } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ROLE_LABELS } from '@/lib/format';

/** Who in the school may be told of the wrong passwords: the personnel, never families. */
const NOTICE_ROLES = RoleSchema.options.filter((r) => r !== 'guardian' && r !== 'student');

/**
 * Sessions and sign-in (SEC-3, SEC-5): the inactivity that closes a session, how recent a sign-in
 * must be for the sensitive actions, the wrong passwords before the wait and who is told.
 */
export function SessionSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/session-settings', { schema: SessionSettingsSchema }),
    [call],
  );
  if (!can.presidenza) return null;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      idleMinutes: Number(f.get('idleMinutes')),
      freshMinutes: Number(f.get('freshMinutes')),
      lockoutThreshold: Number(f.get('lockoutThreshold')),
      lockoutSeconds: Number(f.get('lockoutSeconds')),
      lockoutNoticeRoles: NOTICE_ROLES.filter((r) => f.get(`notice-${r}`) === 'on'),
    };
    const ok = await toast.run(
      () => call('/school/session-settings', { method: 'POST', body }),
      'Scelte sulle sessioni salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Sessioni e accesso"
      hint="Su un PC di classe la sessione si chiude da sola dopo l’inattività che scegli"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : (
        <form key={JSON.stringify(data)} className="form" style={{ marginTop: 12 }} onSubmit={save}>
          <div className="form-row">
            <label className="field">
              Inattività che chiude la sessione (minuti)
              <input
                type="number"
                name="idleMinutes"
                min={5}
                max={720}
                required
                defaultValue={data.idleMinutes}
              />
            </label>
            <label className="field">
              Accesso recente per le azioni delicate (minuti)
              <input
                type="number"
                name="freshMinutes"
                min={1}
                max={240}
                required
                defaultValue={data.freshMinutes}
                aria-describedby="fresh-hint"
              />
            </label>
          </div>
          <p id="fresh-hint" className="label">
            Metodi di accesso, ruoli con poteri e passaggio di consegne chiedono di essere entrati
            da poco.
          </p>
          <div className="form-row">
            <label className="field">
              Password sbagliate prima dell’attesa
              <input
                type="number"
                name="lockoutThreshold"
                min={3}
                max={50}
                required
                defaultValue={data.lockoutThreshold}
              />
            </label>
            <label className="field">
              Prima attesa (secondi, poi raddoppia)
              <input
                type="number"
                name="lockoutSeconds"
                min={10}
                max={3600}
                required
                defaultValue={data.lockoutSeconds}
              />
            </label>
          </div>
          <fieldset>
            <legend className="label">Oltre alla persona, avvisa</legend>
            {NOTICE_ROLES.map((r) => (
              <Checkbox
                key={r}
                name={`notice-${r}`}
                defaultChecked={data.lockoutNoticeRoles.includes(r)}
              >
                {ROLE_LABELS[r] ?? r}
              </Checkbox>
            ))}
          </fieldset>
          <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
