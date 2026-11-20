/**
 * PKCE from the browser (RFC 7636, S256), with WebCrypto only: the tool is a public client, it
 * has no secret, and the verifier never leaves the tab until it is exchanged for the token.
 */

const UNRESERVED = /^[A-Za-z0-9\-._~]{43,128}$/;

function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 32 random bytes as base64url: 43 characters, as RFC 7636 § 4.1 asks. */
export function randomVerifier(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

/** The `state` of the request (RFC 6749 § 10.12): random, checked when the register answers. */
export function randomState(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(16)));
}

/** BASE64URL(SHA256(verifier)), the only method the register accepts. */
export async function challengeOf(verifier: string): Promise<string> {
  if (!UNRESERVED.test(verifier)) throw new Error('PKCE verifier out of RFC 7636 § 4.1');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}
