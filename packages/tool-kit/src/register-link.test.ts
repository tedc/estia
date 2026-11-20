import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { challengeOf, randomVerifier } from './pkce';
import {
  currentConnection,
  disconnect,
  finishConnect,
  redirectUriOf,
  startConnect,
  type TabStorage,
  tokenKey,
} from './register-link';
import { safeReturnPath } from './safe-return';

function memory(): TabStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

const register = {
  apiUrl: 'https://api.registro.example.it',
  webUrl: 'https://registro.example.it',
  clientId: 'apc_TEST0000000000000000000000',
};
const REDIRECT = redirectUriOf('https://orario.example.it', '/estia-orario');

function tokenAnswer(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('PKCE in the browser', () => {
  it('makes a verifier of 43 characters and its S256 challenge, as the register checks it', async () => {
    const verifier = randomVerifier();
    expect(verifier).toMatch(/^[A-Za-z0-9\-_]{43}$/);
    // pkceChallenge of packages/domain, the rule of the register.
    const expected = createHash('sha256').update(verifier, 'ascii').digest('base64url');
    expect(await challengeOf(verifier)).toBe(expected);
    await expect(challengeOf('short')).rejects.toThrow();
  });
});

describe('safe return', () => {
  it.each([
    ['/', '/'],
    ['/lavoro/?classe=3A', '/lavoro/?classe=3A'],
    ['https://evil.example/', '/'],
    ['//evil.example/', '/'],
    ['/\\evil.example', '/'],
    ['javascript:alert(1)', '/'],
    ['/a\nb', '/'],
    [null, '/'],
  ])('%s goes back to %s', (raw, expected) => {
    expect(safeReturnPath(raw)).toBe(expected);
  });
});

describe('connect and disconnect', () => {
  async function started(storage: TabStorage, returnTo = '/lavoro/') {
    const url = new URL(
      await startConnect({
        register,
        redirectUri: REDIRECT,
        scopes: ['timetable.read', 'timetable_proposals.write'],
        returnTo,
        storage,
        now: 1_000,
      }),
    );
    return url;
  }

  it('sends the teacher to the consent page with code, PKCE and state', async () => {
    const url = await started(memory());
    expect(url.origin + url.pathname).toBe('https://registro.example.it/collega');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe(register.clientId);
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://orario.example.it/estia-orario/collegato/',
    );
    expect(url.searchParams.get('scope')).toBe('timetable.read timetable_proposals.write');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9\-_]{43}$/);
    expect(url.searchParams.get('state')).toBeTruthy();
  });

  it('keeps the path of a register published under one', async () => {
    const url = new URL(
      await startConnect({
        register: { ...register, webUrl: 'https://scuola.example.it/registro' },
        redirectUri: REDIRECT,
        scopes: ['timetable.read'],
        returnTo: '/',
        storage: memory(),
      }),
    );
    expect(url.origin + url.pathname).toBe('https://scuola.example.it/registro/collega');
  });

  it('never hands one tool the token of another on the same origin', () => {
    const storage = memory();
    const other = { ...register, clientId: 'apc_OTHER000000000000000000000' };
    storage.setItem(
      tokenKey(other.clientId),
      JSON.stringify({ accessToken: 'sch_X.other', expiresAt: Date.now() + 60_000, scopes: [] }),
    );
    expect(currentConnection(register, storage)).toBeNull();
    expect(currentConnection(other, storage)?.accessToken).toBe('sch_X.other');
  });

  it('exchanges the code with the verifier, keeps the token in the tab, goes back safely', async () => {
    const storage = memory();
    const url = await started(storage, '//evil.example/');
    const state = url.searchParams.get('state');
    const challenge = url.searchParams.get('code_challenge');
    let sent: Record<string, string> = {};
    const result = await finishConnect({
      register,
      search: `?code=sch_X.code&state=${state}`,
      storage,
      now: 2_000,
      fetch: async (input, init) => {
        expect(String(input)).toBe('https://api.registro.example.it/oauth/token');
        sent = JSON.parse(String(init?.body));
        return tokenAnswer(200, {
          access_token: 'sch_X.token',
          token_type: 'Bearer',
          expires_in: 3600,
          scope: 'timetable.read',
        });
      },
    });
    expect(sent).toMatchObject({
      grant_type: 'authorization_code',
      code: 'sch_X.code',
      redirect_uri: REDIRECT,
      client_id: register.clientId,
    });
    expect(await challengeOf(sent.code_verifier ?? '')).toBe(challenge);
    expect(result).toEqual({
      ok: true,
      returnTo: '/',
      connection: { accessToken: 'sch_X.token', expiresAt: 3_602_000, scopes: ['timetable.read'] },
    });
    expect(currentConnection(register, storage, 3_000)?.accessToken).toBe('sch_X.token');
    // At its time the token is forgotten.
    expect(currentConnection(register, storage, 3_602_000)).toBeNull();
  });

  it('refuses another state, a refusal, an old request, and never replays one', async () => {
    const storage = memory();
    const url = await started(storage);
    const never = async (): Promise<Response> => {
      throw new Error('must not call the register');
    };
    const wrong = await finishConnect({
      register,
      search: '?code=c&state=other',
      storage,
      fetch: never,
    });
    expect(wrong).toMatchObject({ ok: false, returnTo: '/lavoro/' });
    // The request was used up: the right state no longer works either.
    const again = await finishConnect({
      register,
      search: `?code=c&state=${url.searchParams.get('state')}`,
      storage,
      fetch: never,
    });
    expect(again.ok).toBe(false);

    const refused = await started(storage);
    expect(
      await finishConnect({
        register,
        search: `?error=access_denied&state=${refused.searchParams.get('state')}`,
        storage,
        now: 1_500,
        fetch: never,
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('rifiutato') });

    const old = await started(storage);
    expect(
      await finishConnect({
        register,
        search: `?code=c&state=${old.searchParams.get('state')}`,
        storage,
        now: 1_000 + 16 * 60_000,
        fetch: never,
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('scaduta') });
  });

  it('shows the register’s message when the code is refused', async () => {
    const storage = memory();
    const url = await started(storage);
    const result = await finishConnect({
      register,
      search: `?code=c&state=${url.searchParams.get('state')}`,
      storage,
      now: 1_500,
      fetch: async () =>
        tokenAnswer(400, {
          code: 'invalid_grant',
          message: 'Codice non valido, scaduto o già usato.',
        }),
    });
    expect(result).toMatchObject({ ok: false, message: 'Codice non valido, scaduto o già usato.' });
    expect(currentConnection(register, storage)).toBeNull();
  });

  it('«Scollega» revokes the token in the register and forgets it, even offline', async () => {
    const storage = memory();
    storage.setItem(
      tokenKey(register.clientId),
      JSON.stringify({ accessToken: 'sch_X.token', expiresAt: Date.now() + 60_000, scopes: [] }),
    );
    let auth = '';
    const out = await disconnect({
      register,
      storage,
      fetch: async (input, init) => {
        expect(String(input)).toBe('https://api.registro.example.it/client/disconnect');
        auth = new Headers(init?.headers).get('authorization') ?? '';
        return tokenAnswer(200, { id: 'cgr_X' });
      },
    });
    expect(out).toEqual({ revoked: true });
    expect(auth).toBe('Bearer sch_X.token');
    expect(currentConnection(register, storage)).toBeNull();

    storage.setItem(
      tokenKey(register.clientId),
      JSON.stringify({ accessToken: 't', expiresAt: Date.now() + 60_000, scopes: [] }),
    );
    const offline = await disconnect({
      register,
      storage,
      fetch: async () => {
        throw new TypeError('offline');
      },
    });
    expect(offline).toEqual({ revoked: false });
    expect(currentConnection(register, storage)).toBeNull();
  });
});
