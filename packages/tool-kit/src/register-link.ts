import { type Client, createClient } from '@registro/client';
import { z } from 'zod';
import type { ToolConfig } from './config';
import { challengeOf, randomState, randomVerifier } from './pkce';
import { safeReturnPath } from './safe-return';

/**
 * «Collega il registro» (PRV-2) from a tool that lives outside the register: OAuth 2 with an
 * authorization code and PKCE, as a public client. The token lives in this tab only
 * (sessionStorage): closing the tab forgets it, «Scollega» revokes it in the register too.
 */

/** The page of the tool the register comes back to; registered by the school exactly. */
export const CONNECTED_PATH = '/collegato/';

/**
 * The keys of the tab, one pair per register client: tools published on the same origin (the
 * GitHub Pages of one account, `/estia-orario` and `/estia-supplenze`) share sessionStorage, and
 * one tool must never pick up the token or the pending request of another.
 */
export function pendingKey(clientId: string): string {
  return `registro.connect.pending.${clientId}`;
}
export function tokenKey(clientId: string): string {
  return `registro.connect.token.${clientId}`;
}

/** What a tab remembers while the teacher is on the consent page of the register. */
const PendingSchema = z.object({
  state: z.string(),
  verifier: z.string(),
  redirectUri: z.string(),
  returnTo: z.string(),
  startedAt: z.number(),
});

export const ConnectionSchema = z.object({
  accessToken: z.string(),
  /** Milliseconds since the epoch. */
  expiresAt: z.number(),
  scopes: z.array(z.string()),
});
export type Connection = z.infer<typeof ConnectionSchema>;

/** What the token endpoint answers (RFC 6749 § 5.1), as `TokenResponseSchema` of the register. */
const TokenSchema = z.object({
  access_token: z.string(),
  token_type: z.literal('Bearer'),
  expires_in: z.number(),
  scope: z.string(),
});

/** The storage of the tab; another one in the tests. */
export type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type Register = NonNullable<ToolConfig['register']>;

/** The address the register sends the code back to: the tool's own page, as registered. */
export function redirectUriOf(origin: string, basePath: string): string {
  return `${origin}${basePath}${CONNECTED_PATH}`;
}

/**
 * Prepares the request and returns the address of the register's consent page (`/collega`). The
 * tool sends the teacher there with `location.assign`; nothing is sent to the register yet.
 */
export async function startConnect(input: {
  register: Register;
  redirectUri: string;
  scopes: readonly string[];
  /** The page to come back to after the consent; only a path of the tool is kept. */
  returnTo: string;
  storage: TabStorage;
  now?: number;
}): Promise<string> {
  const verifier = randomVerifier();
  const state = randomState();
  const pending = {
    state,
    verifier,
    redirectUri: input.redirectUri,
    returnTo: safeReturnPath(input.returnTo),
    startedAt: input.now ?? Date.now(),
  };
  input.storage.setItem(pendingKey(input.register.clientId), JSON.stringify(pending));
  // `webUrl` may carry a path (the register under `/registro`): kept, not replaced by `/collega`.
  const url = new URL(`${input.register.webUrl}/collega`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', input.register.clientId);
  url.searchParams.set('redirect_uri', input.redirectUri);
  url.searchParams.set('scope', input.scopes.join(' '));
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', await challengeOf(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export type FinishResult =
  | { ok: true; connection: Connection; returnTo: string }
  | { ok: false; message: string; returnTo: string };

/** The consent is good for a few minutes: an old request in the tab is not trusted. */
const PENDING_MINUTES = 15;

/**
 * On the page `/collegato/`: checks the `state`, exchanges the code with the verifier, keeps the
 * token in the tab. The request is forgotten whatever happens, so it cannot be replayed.
 */
export async function finishConnect(input: {
  register: Register;
  search: string;
  storage: TabStorage;
  fetch?: typeof fetch;
  now?: number;
}): Promise<FinishResult> {
  const q = new URLSearchParams(input.search);
  const raw = input.storage.getItem(pendingKey(input.register.clientId));
  input.storage.removeItem(pendingKey(input.register.clientId));
  const pending = raw ? PendingSchema.safeParse(safeJson(raw)) : null;
  const returnTo = pending?.success ? safeReturnPath(pending.data.returnTo) : '/';
  const now = input.now ?? Date.now();
  if (!pending?.success || now - pending.data.startedAt > PENDING_MINUTES * 60_000)
    return {
      ok: false,
      returnTo,
      message: 'Richiesta scaduta o aperta in un’altra scheda: collega di nuovo.',
    };
  if (q.get('state') !== pending.data.state)
    return {
      ok: false,
      returnTo,
      message: 'La risposta del registro non è per questa richiesta: collega di nuovo.',
    };
  if (q.get('error'))
    return {
      ok: false,
      returnTo,
      message:
        q.get('error') === 'access_denied'
          ? 'Collegamento rifiutato nel registro. Lo strumento continua a funzionare da solo.'
          : 'Il registro non ha collegato lo strumento: riprova o chiedi alla segreteria.',
    };
  const code = q.get('code');
  if (!code)
    return { ok: false, returnTo, message: 'Manca il codice del registro: collega di nuovo.' };

  let response: Response;
  try {
    response = await (input.fetch ?? fetch)(`${input.register.apiUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        redirect_uri: pending.data.redirectUri,
        client_id: input.register.clientId,
        code_verifier: pending.data.verifier,
      }),
    });
  } catch {
    return {
      ok: false,
      returnTo,
      message: 'Il registro non risponde: controlla la rete e riprova.',
    };
  }
  const body = safeJson(await response.text());
  const token = TokenSchema.safeParse(body);
  if (!response.ok || !token.success)
    return {
      ok: false,
      returnTo,
      message: errorMessage(body) ?? 'Il registro ha rifiutato il codice: collega di nuovo.',
    };
  const connection: Connection = {
    accessToken: token.data.access_token,
    expiresAt: now + token.data.expires_in * 1000,
    scopes: token.data.scope.split(' ').filter(Boolean),
  };
  input.storage.setItem(tokenKey(input.register.clientId), JSON.stringify(connection));
  return { ok: true, connection, returnTo };
}

/** The connection of this tab, if it has one still within its time. */
export function currentConnection(
  register: Pick<Register, 'clientId'>,
  storage: TabStorage,
  now = Date.now(),
): Connection | null {
  const key = tokenKey(register.clientId);
  const raw = storage.getItem(key);
  const parsed = raw ? ConnectionSchema.safeParse(safeJson(raw)) : null;
  if (!parsed?.success) return null;
  if (parsed.data.expiresAt <= now) {
    storage.removeItem(key);
    return null;
  }
  return parsed.data;
}

/** Forgets the token of this tab (the register already refused it, or the tab disconnects). */
export function forgetConnection(register: Pick<Register, 'clientId'>, storage: TabStorage): void {
  storage.removeItem(tokenKey(register.clientId));
}

/**
 * «Scollega»: the register ends the access (`POST /client/disconnect`), then the tab forgets the
 * token. If the register cannot be reached the token is forgotten anyway, and it still ends at
 * its time or when the teacher revokes it from «Strumenti collegati».
 */
export async function disconnect(input: {
  register: Register;
  storage: TabStorage;
  fetch?: typeof fetch;
}): Promise<{ revoked: boolean }> {
  const connection = currentConnection(input.register, input.storage);
  forgetConnection(input.register, input.storage);
  if (!connection) return { revoked: false };
  try {
    const response = await (input.fetch ?? fetch)(`${input.register.apiUrl}/client/disconnect`, {
      method: 'POST',
      headers: { authorization: `Bearer ${connection.accessToken}`, accept: 'application/json' },
    });
    return { revoked: response.ok || response.status === 401 };
  } catch {
    return { revoked: false };
  }
}

/** The typed client of the register (`packages/client`) with the tool's token. */
export function registerClient(register: Register, connection: Connection): Client {
  return createClient({ baseUrl: register.apiUrl, token: connection.accessToken });
}

/**
 * Inside the register (TOOL-3) the tool works with the session of whoever is signed in, from the
 * register's own origin: no OAuth, the same API the web app calls.
 */
export function sessionClient(apiUrl: string, schoolId?: string): Client {
  return createClient({
    baseUrl: apiUrl,
    credentials: 'include',
    ...(schoolId ? { schoolId } : {}),
  });
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function errorMessage(body: unknown): string | null {
  return body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
    ? body.message
    : null;
}
