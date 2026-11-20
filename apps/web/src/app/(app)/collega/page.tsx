'use client';

import { PlugsConnectedIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import { AuthorizationCodeSchema, ClientConsentSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CLIENT_SCOPE_LABELS } from '@/lib/format';

interface Request {
  clientId: string;
  redirectUri: string;
  scope: string;
  state: string | null;
  codeChallenge: string;
  codeChallengeMethod: string;
  responseType: string;
}

function readRequest(): Request | null {
  const q = new URLSearchParams(window.location.search);
  const clientId = q.get('client_id');
  const redirectUri = q.get('redirect_uri');
  const codeChallenge = q.get('code_challenge');
  if (!clientId || !redirectUri || !codeChallenge) return null;
  return {
    clientId,
    redirectUri,
    scope: q.get('scope') ?? '',
    state: q.get('state'),
    codeChallenge,
    codeChallengeMethod: q.get('code_challenge_method') ?? 'plain',
    responseType: q.get('response_type') ?? 'code',
  };
}

/** Back to the tool with the answer (RFC 6749 § 4.1.2): the code, or the refusal. */
function backToTool(request: Request, params: Record<string, string>) {
  const url = new URL(request.redirectUri);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (request.state !== null) url.searchParams.set('state', request.state);
  window.location.assign(url.toString());
}

/**
 * The consent of the teacher to an external tool of the school (PRV-2), the authorization page
 * of OAuth 2: what the tool is and what it may do. A wrong tool or address stays here, never
 * goes back to the address (it might not be the school's tool).
 */
export default function ConnectToolPage() {
  const { call, can } = useSession();
  const toast = useToast();
  const [request, setRequest] = useState<Request | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => setRequest(readRequest()), []);

  const valid =
    request && request.responseType === 'code' && request.codeChallengeMethod === 'S256';
  const { data, error, reload } = useLoad(
    () =>
      valid && request
        ? call(
            `/api-clients/${encodeURIComponent(request.clientId)}/consent?redirectUri=${encodeURIComponent(request.redirectUri)}&scope=${encodeURIComponent(request.scope)}`,
            { schema: ClientConsentSchema },
          )
        : Promise.resolve(null),
    [call, valid, request],
  );

  async function allow() {
    if (!request) return;
    setBusy(true);
    let code: string | null = null;
    const ok = await toast.run(async () => {
      const answer = await call('/client-grants/authorize', {
        method: 'POST',
        schema: AuthorizationCodeSchema,
        body: {
          clientId: request.clientId,
          redirectUri: request.redirectUri,
          scope: request.scope,
          codeChallenge: request.codeChallenge,
          codeChallengeMethod: 'S256',
        },
      });
      code = answer.code;
    }, 'Strumento collegato');
    if (ok && code) backToTool(request, { code });
    else setBusy(false);
  }

  return (
    <>
      <PageHead
        title="Collega uno strumento"
        subtitle="Uno strumento della scuola chiede di lavorare con il tuo accesso"
      />
      {request === undefined ? (
        <Loading rows={3} />
      ) : !valid ? (
        <Empty title="Richiesta incompleta.">
          Apri il collegamento dallo strumento («Collega al registro»): manca qualcosa
          nell’indirizzo, o lo strumento non usa PKCE con S256.
        </Empty>
      ) : !can.teacher && !can.presidenza ? (
        // The presidenza may connect «Supplenze» (TOOL-2): the API says which tools.
        <Empty title="Solo un docente collega uno strumento.">
          Entra con il tuo accesso da docente e riapri il collegamento.
        </Empty>
      ) : error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data ? (
        <Loading rows={3} />
      ) : (
        <Block
          title={data.name}
          hint="Registrato dalla scuola. Puoi revocare l’accesso quando vuoi da «Strumenti collegati»."
        >
          <p className="label" style={{ marginTop: 12 }}>
            Potrà
          </p>
          <ul className="plain todo-list">
            {data.scopes.map((scope) => (
              <li key={scope} className="todo">
                <ShieldCheckIcon size={18} aria-hidden="true" />
                <div className="what">
                  {CLIENT_SCOPE_LABELS[scope]?.label ?? scope}
                  <small>{CLIENT_SCOPE_LABELS[scope]?.hint}</small>
                </div>
              </li>
            ))}
          </ul>
          <p className="label" style={{ marginTop: 12 }}>
            {limitsOf(data.scopes)}
          </p>
          <div className="form-row" style={{ marginTop: 16 }}>
            <button
              type="button"
              className="btn accent"
              disabled={busy}
              onClick={() => void allow()}
            >
              <PlugsConnectedIcon size={16} aria-hidden="true" /> Consenti
            </button>
            <button
              type="button"
              className="btn line"
              disabled={busy}
              onClick={() => request && backToTool(request, { error: 'access_denied' })}
            >
              Non consentire
            </button>
          </div>
        </Block>
      )}
    </>
  );
}

/**
 * What the tool will not see and what its proposals are worth, by the scopes it asks: the consent
 * must not tell a tool of the substitutions, which reads the day's absences, that it sees none.
 */
function limitsOf(scopes: readonly string[]): string {
  const absences = scopes.some((s) => s.startsWith('substitution'));
  const grades = scopes.some((s) => s.startsWith('assessments') || s.startsWith('grade'));
  const parts = [
    absences
      ? 'Non vedrà i motivi delle assenze, note, PEI e PDP, famiglie.'
      : `Non vedrà ${grades ? '' : 'voti, '}assenze, note, PEI e PDP, famiglie.`,
  ];
  if (grades)
    parts.push(
      'A studenti e famiglie arriva solo il voto che confermi, con il tuo commento: mai punti o risposte.',
    );
  if (absences) parts.push('Una supplenza proposta vale solo quando una persona la conferma.');
  if (scopes.some((s) => s.startsWith('timetable')))
    parts.push('Un orario proposto vale solo quando una persona lo adotta nel registro.');
  return parts.join(' ');
}
