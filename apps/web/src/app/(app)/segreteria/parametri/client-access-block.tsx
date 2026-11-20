'use client';

import { PlusIcon } from '@phosphor-icons/react';
import {
  type ApiClient,
  ApiClientListSchema,
  CLIENT_SCOPES,
  ClientAccessSettingsSchema,
  TOOL_KINDS,
  TOOL_SCOPES,
} from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { GrantsBlock } from '@/components/client-grants';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CLIENT_SCOPE_LABELS, TOOL_KIND_LABELS } from '@/lib/format';

type ToolChoice = (typeof TOOL_KINDS)[number] | 'other';

/**
 * External tools of the school (PRV-2), such as apps/verifica or apps/orario: the presidenza
 * registers them with their exact return addresses and what they may do, chooses how long an
 * access lasts and whether the points of the proposals are kept, and sees every access.
 */
export function ClientAccessBlock() {
  const { can } = useSession();
  if (!can.presidenza) return null;
  return (
    <>
      <SettingsBlock />
      <ToolsBlock />
      <GrantsBlock />
    </>
  );
}

function SettingsBlock() {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/client-access-settings', { schema: ClientAccessSettingsSchema }),
    [call],
  );

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      tokenMinutes: Math.round(Number(f.get('tokenHours')) * 60),
      keepPoints: f.get('keepPoints') === 'on',
    };
    const ok = await toast.run(
      () => call('/school/client-access-settings', { method: 'POST', body }),
      'Scelte sugli strumenti salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Strumenti collegati"
      hint="Un docente collega uno strumento con il suo accesso; a studenti e famiglie arriva solo il voto confermato"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form key={JSON.stringify(data)} className="form" style={{ marginTop: 12 }} onSubmit={save}>
          <label className="field">
            Durata di un accesso (ore)
            <input
              type="number"
              name="tokenHours"
              min={0.25}
              max={24}
              step={0.25}
              required
              defaultValue={data.tokenMinutes / 60}
              aria-describedby="token-hours-hint"
            />
          </label>
          <p id="token-hours-hint" className="label">
            Poi il docente collega di nuovo lo strumento. Può revocarlo prima quando vuole.
          </p>
          <Checkbox name="keepPoints" defaultChecked={data.keepPoints}>
            Conserva i punti delle proposte (li vedono solo il docente e la presidenza)
          </Checkbox>
          <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}

function ToolsBlock() {
  const { call } = useSession();
  const toast = useToast();
  const [editing, setEditing] = useState<ApiClient | 'new' | null>(null);
  // A new tool starts from the scopes of its kind: the presidenza may still take some away.
  const [tool, setTool] = useState<ToolChoice>('assessment');
  const { data, error, reload } = useLoad(
    () => call('/api-clients', { schema: ApiClientListSchema }),
    [call],
  );
  const active = (data ?? []).filter((c) => !c.archived);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get('name') ?? '').trim(),
      redirectUris: String(f.get('redirectUris') ?? '')
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean),
      scopes: CLIENT_SCOPES.filter((s) => f.get(`scope-${s}`) === 'on'),
    };
    const ok = await toast.run(
      () =>
        call(editing === 'new' ? '/api-clients' : `/api-clients/${editing.id}`, {
          method: 'POST',
          body,
        }),
      editing === 'new' ? 'Strumento registrato' : 'Strumento aggiornato',
    );
    if (ok) {
      setEditing(null);
      void reload();
    }
  }

  async function archive(client: ApiClient) {
    const ok = await toast.run(
      () => call(`/api-clients/${client.id}/archive`, { method: 'POST', body: {} }),
      'Strumento archiviato: i suoi accessi non funzionano più',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Strumenti della scuola"
      hint="Il codice dello strumento (client_id) va nella sua configurazione"
      action={
        <button type="button" className="btn small line" onClick={() => setEditing('new')}>
          <PlusIcon size={14} aria-hidden="true" /> Registra uno strumento
        </button>
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : active.length === 0 ? (
        <Empty title="Nessuno strumento registrato.">
          Registra ogni strumento (verifica, supplenze, orario) con il suo indirizzo di ritorno: poi
          i docenti lo collegano al registro.
        </Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 12 }}>
          {active.map((c) => (
            <li key={c.id} className="todo">
              <div className="what">
                {c.name} <code>{c.id}</code>
                <small>
                  {c.scopes.map((s) => CLIENT_SCOPE_LABELS[s]?.label ?? s).join('; ')} · ritorno:{' '}
                  {c.redirectUris.join(', ')}
                </small>
              </div>
              <div className="actions">
                <button type="button" className="btn small ghost" onClick={() => setEditing(c)}>
                  Modifica
                </button>
                <button
                  type="button"
                  className="btn small ghost"
                  aria-label={`Archivia ${c.name}`}
                  onClick={() => void archive(c)}
                >
                  Archivia
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <Dialog
          title={editing === 'new' ? 'Registra uno strumento' : `Modifica ${editing.name}`}
          onClose={() => setEditing(null)}
        >
          <form className="form" onSubmit={save}>
            {editing === 'new' ? (
              <SelectField<ToolChoice>
                label="Strumento"
                value={tool}
                onChange={setTool}
                options={[
                  ...TOOL_KINDS.map((k) => [k, TOOL_KIND_LABELS[k] ?? k] as const),
                  ['other', 'Un altro strumento'] as const,
                ]}
              />
            ) : null}
            <label className="field">
              Nome
              <input
                key={editing === 'new' ? tool : editing.id}
                name="name"
                required
                maxLength={80}
                defaultValue={
                  editing === 'new'
                    ? tool === 'other'
                      ? ''
                      : (TOOL_KIND_LABELS[tool] ?? '')
                    : editing.name
                }
              />
            </label>
            <label className="field">
              Indirizzi di ritorno, uno per riga
              <textarea
                name="redirectUris"
                required
                rows={3}
                defaultValue={editing === 'new' ? '' : editing.redirectUris.join('\n')}
                aria-describedby="redirect-hint"
              />
            </label>
            <p id="redirect-hint" className="label">
              Esatti, con https:// (http solo per localhost): lo strumento torna solo lì.
            </p>
            <fieldset>
              <legend className="label">Che cosa può fare</legend>
              {CLIENT_SCOPES.map((s) => (
                <Checkbox
                  key={editing === 'new' ? `${tool}-${s}` : s}
                  name={`scope-${s}`}
                  defaultChecked={
                    editing === 'new'
                      ? tool !== 'other' && TOOL_SCOPES[tool].includes(s)
                      : editing.scopes.includes(s)
                  }
                >
                  {CLIENT_SCOPE_LABELS[s]?.label ?? s}
                </Checkbox>
              ))}
            </fieldset>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Salva
            </button>
          </form>
        </Dialog>
      ) : null}
    </Block>
  );
}
