import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';

/** What the identity provider says about the person: the claims of id_token and userinfo. */
export type Claims = Record<string, unknown>;

/**
 * An OIDC provider for tests, on 127.0.0.1, standing in for iam-proxy-italia: discovery, JWKS,
 * token and userinfo endpoints, with RS256 id_tokens. There is no login page: the test reads
 * `state` and `nonce` from the authorization URL and calls the callback itself, as the browser
 * would after SPID. `nextClaims` is who signs in next.
 */
export async function startFakeOidc(options: { clientId: string; clientSecret: string }) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = randomUUID();
  const state: { nextClaims: Claims; tokenRequests: number } = { nextClaims: {}, tokenRequests: 0 };
  // code → what the authorization request carried, as the real provider remembers it.
  const codes = new Map<string, { nonce?: string; challenge?: string; claims: Claims }>();
  const tokens = new Map<string, Claims>();
  let issuer = '';

  const idToken = (claims: Claims, nonce?: string) => {
    const now = Math.floor(Date.now() / 1000);
    const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
    const body = `${encode({ alg: 'RS256', typ: 'JWT', kid })}.${encode({
      iss: issuer,
      aud: options.clientId,
      iat: now,
      exp: now + 300,
      ...(nonce ? { nonce } : {}),
      ...claims,
    })}`;
    return `${body}.${sign('sha256', Buffer.from(body), privateKey).toString('base64url')}`;
  };

  const server: Server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', issuer);
    const json = (status: number, body: unknown) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    if (url.pathname === '/.well-known/openid-configuration') {
      return json(200, {
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        userinfo_endpoint: `${issuer}/userinfo`,
        jwks_uri: `${issuer}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['pairwise'],
        id_token_signing_alg_values_supported: ['RS256'],
        code_challenge_methods_supported: ['S256'],
      });
    }
    if (url.pathname === '/jwks') {
      return json(200, { keys: [{ ...publicKey.export({ format: 'jwk' }), kid, use: 'sig' }] });
    }
    if (url.pathname === '/token' && request.method === 'POST') {
      state.tokenRequests += 1;
      const form = new URLSearchParams(await readBody(request));
      const basic = request.headers.authorization?.replace(/^Basic /, '');
      const [id, secret] = basic
        ? Buffer.from(basic, 'base64').toString('utf8').split(':').map(decodeURIComponent)
        : [form.get('client_id'), form.get('client_secret')];
      if (id !== options.clientId || secret !== options.clientSecret) {
        return json(401, { error: 'invalid_client' });
      }
      const grant = codes.get(form.get('code') ?? '');
      codes.delete(form.get('code') ?? '');
      const verifier = form.get('code_verifier') ?? '';
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      if (!grant || (grant.challenge && grant.challenge !== challenge)) {
        return json(400, { error: 'invalid_grant' });
      }
      const accessToken = randomUUID();
      tokens.set(accessToken, grant.claims);
      return json(200, {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: 300,
        id_token: idToken({ sub: grant.claims.sub }, grant.nonce),
      });
    }
    if (url.pathname === '/userinfo') {
      const claims = tokens.get(request.headers.authorization?.replace(/^Bearer /, '') ?? '');
      return claims ? json(200, claims) : json(401, { error: 'invalid_token' });
    }
    json(404, { error: 'not_found' });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  issuer = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;

  return {
    discoveryUrl: `${issuer}/.well-known/openid-configuration`,
    state,
    /**
     * What the provider does after the person authenticates: a code for the claims in
     * `nextClaims`, bound to the nonce and PKCE challenge of this authorization URL.
     */
    authorize(authorizationUrl: string): { code: string; state: string } {
      const url = new URL(authorizationUrl);
      if (url.searchParams.get('client_id') !== options.clientId) {
        throw new Error(`unexpected client_id in ${authorizationUrl}`);
      }
      const code = randomUUID();
      codes.set(code, {
        nonce: url.searchParams.get('nonce') ?? undefined,
        challenge: url.searchParams.get('code_challenge') ?? undefined,
        claims: { sub: randomUUID(), ...state.nextClaims },
      });
      return { code, state: url.searchParams.get('state') ?? '' };
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function readBody(request: IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of request) body += chunk;
  return body;
}
