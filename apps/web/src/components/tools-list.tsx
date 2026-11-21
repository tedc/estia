'use client';

import { ArrowSquareOutIcon, PlugsIcon } from '@phosphor-icons/react';
import { type Tool, ToolListSchema } from '@registro/contracts';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CLIENT_SCOPE_LABELS, formatInstant } from '@/lib/format';

const scopeWords = (scopes: readonly string[]) =>
  scopes.map((s) => CLIENT_SCOPE_LABELS[s]?.label ?? s).join('; ');

/**
 * Where the person stands with a tool: not registered by the school, registered and not
 * connected, connected with what it may do (TOOL-3). The tag never relies on colour alone.
 */
export function toolState(tool: Tool): {
  tag: string;
  tone: 'amber' | 'ink' | 'green';
  text: string;
} {
  if (!tool.clientId)
    return {
      tag: 'Da registrare',
      tone: 'amber',
      text: 'La scuola non l’ha ancora registrato: chiedilo alla presidenza.',
    };
  if (tool.accesses.length > 0)
    return {
      tag: 'Collegato',
      tone: 'green',
      text: tool.accesses
        .map(
          (a) =>
            `Hai dato l’accesso: ${scopeWords(a.scopes)}${
              a.lastUsedAt ? ` · ultimo uso ${formatInstant(a.lastUsedAt)}` : ''
            }`,
        )
        .join(' · '),
    };
  return {
    tag: 'Registrato',
    tone: 'ink',
    text: tool.mayConnect
      ? `Registrato dalla scuola, non collegato: dallo strumento scegli «Collega al registro». Potrà: ${scopeWords(tool.scopes)}.`
      : 'Registrato dalla scuola: lo collega chi ha il ruolo giusto.',
  };
}

/**
 * The tools of the school (TOOL-3), as the register lists them: Verifica, Supplenze, Orario and
 * those the school added, with what each is for, where it opens, whether the school registered
 * it and the person's own access (what it may do, «Revoca»).
 */
export function ToolsBlock() {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, status, reload } = useLoad(
    () => call('/tools', { schema: ToolListSchema }),
    [call],
  );

  async function revoke(tool: Tool, grantId: string) {
    const ok = await toast.run(
      () => call(`/client-grants/${grantId}/revoke`, { method: 'POST', body: {} }),
      `Accesso di ${tool.name} revocato`,
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Strumenti della scuola"
      hint="Si aprono a parte e lavorano da soli; collegati, mandano al registro solo proposte"
    >
      {error ? <ErrorNote error={error} status={status} retry={reload} /> : null}
      {!data ? (
        error ? null : (
          <Loading rows={3} />
        )
      ) : data.length === 0 ? (
        <Empty title="Nessuno strumento.">
          La presidenza li registra in Parametri della scuola.
        </Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 12 }} aria-label="Strumenti">
          {data.map((tool) => (
            <li key={tool.clientId ?? tool.kind} className="todo">
              <div className="what">
                <h3 style={{ margin: 0, fontSize: 'inherit' }}>
                  <PlugsIcon size={14} aria-hidden="true" /> {tool.name}
                </h3>
                <small>{tool.purpose}</small>
                <small>{toolState(tool).text}</small>
              </div>
              <div className="actions">
                <span className={`tag ${toolState(tool).tone}`}>{toolState(tool).tag}</span>
                {tool.openUrl ? (
                  <a
                    className="btn small line"
                    href={tool.openUrl}
                    target="_blank"
                    rel="noopener"
                    aria-label={`Apri ${tool.name} (in una nuova scheda)`}
                  >
                    Apri <ArrowSquareOutIcon size={14} aria-hidden="true" />
                  </a>
                ) : null}
                {tool.accesses.map((a) => (
                  <button
                    key={a.grantId}
                    type="button"
                    className="btn small danger"
                    aria-label={`Revoca l’accesso di ${tool.name}`}
                    onClick={() => void revoke(tool, a.grantId)}
                  >
                    Revoca
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}
