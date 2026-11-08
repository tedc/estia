'use client';

import { PlugsIcon } from '@phosphor-icons/react';
import { ClientGrantListSchema } from '@registro/contracts';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CLIENT_GRANT_STATE_LABELS, CLIENT_SCOPE_LABELS, formatInstant } from '@/lib/format';

/** The accesses of the tools: the teacher's own; the presidenza sees every teacher's. */
export function GrantsBlock() {
  const { call, can, personName } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/client-grants', { schema: ClientGrantListSchema }),
    [call],
  );

  async function revoke(id: string) {
    const ok = await toast.run(
      () => call(`/client-grants/${id}/revoke`, { method: 'POST', body: {} }),
      'Accesso revocato',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title={can.presidenza ? 'Accessi degli strumenti' : 'I tuoi accessi'}
      hint="Ogni chiamata di uno strumento resta nel registro delle operazioni"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : data.length === 0 ? (
        <Empty title="Nessuno strumento collegato.">
          Dallo strumento della scuola scegli «Collega al registro» e consenti l’accesso.
        </Empty>
      ) : (
        <table className="table" style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th scope="col">Strumento</th>
              {can.presidenza ? <th scope="col">Docente</th> : null}
              <th scope="col">Permessi</th>
              <th scope="col">Stato</th>
              <th scope="col">Ultimo uso</th>
              <th scope="col">
                <span className="sr-only">Azioni</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((g) => (
              <tr key={g.id}>
                <th scope="row">
                  <PlugsIcon size={14} aria-hidden="true" /> {g.clientName}
                </th>
                {can.presidenza ? <td>{personName(g.userId)}</td> : null}
                <td>{g.scopes.map((s) => CLIENT_SCOPE_LABELS[s]?.label ?? s).join('; ')}</td>
                <td>
                  <span className={`tag ${g.state === 'live' ? 'green' : 'ink'}`}>
                    {CLIENT_GRANT_STATE_LABELS[g.state] ?? g.state}
                  </span>
                </td>
                <td>{g.lastUsedAt ? formatInstant(g.lastUsedAt) : '—'}</td>
                <td>
                  {g.state === 'live' ? (
                    <button
                      type="button"
                      className="btn small danger"
                      aria-label={`Revoca l’accesso di ${g.clientName}`}
                      onClick={() => void revoke(g.id)}
                    >
                      Revoca
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Block>
  );
}
