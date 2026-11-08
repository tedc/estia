import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  createPublicKey,
  hkdfSync,
  randomBytes,
  sign,
} from 'node:crypto';

/**
 * Web Push without dependencies, on the crypto of Node: the payload encrypted for the browser
 * (RFC 8291, `aes128gcm` of RFC 8188) and the server identified with VAPID (RFC 8292). The push
 * service (Google, Mozilla, Apple, Microsoft) only relays bytes it cannot read.
 */

/** A browser's subscription, as `PushManager.subscribe()` gives it. */
export interface PushTarget {
  endpoint: string;
  /** The browser's P-256 public key, uncompressed, base64url (65 bytes). */
  p256dh: string;
  /** The browser's authentication secret, base64url (16 bytes). */
  auth: string;
}

/** The server's VAPID key pair (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`) and contact. */
export interface VapidKeys {
  /** Uncompressed P-256 public key, base64url (65 bytes): the browser subscribes with it. */
  publicKey: string;
  /** The private scalar, base64url (32 bytes). */
  privateKey: string;
  /** `mailto:` or `https:` address the push service can write to. */
  subject: string;
}

const b64url = (buffer: Buffer | Uint8Array) => Buffer.from(buffer).toString('base64url');
const fromB64url = (text: string) => Buffer.from(text, 'base64url');

/** A new VAPID key pair, for `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. */
export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return { publicKey: b64url(ecdh.getPublicKey()), privateKey: b64url(ecdh.getPrivateKey()) };
}

/** Whether the two halves are a P-256 pair: checked at startup, not at the first push. */
export function vapidKeysMatch(publicKey: string, privateKey: string): boolean {
  try {
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(fromB64url(privateKey));
    return ecdh.getPublicKey().equals(fromB64url(publicKey));
  } catch {
    return false;
  }
}

/**
 * The `Authorization` header of RFC 8292: a JWT signed with ES256 for the origin of the push
 * service, valid 12 hours (the most the services accept is 24).
 */
export function vapidAuthorization(endpoint: string, keys: VapidKeys, now = new Date()): string {
  const header = b64url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(
    Buffer.from(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(now.getTime() / 1000) + 12 * 3600,
        sub: keys.subject,
      }),
    ),
  );
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), {
    key: vapidPrivateKey(keys),
    dsaEncoding: 'ieee-p1363',
  });
  return `vapid t=${header}.${claims}.${b64url(signature)}, k=${keys.publicKey}`;
}

function vapidPrivateKey(keys: Pick<VapidKeys, 'publicKey' | 'privateKey'>) {
  const pub = fromB64url(keys.publicKey);
  return createPrivateKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: keys.privateKey,
      x: b64url(pub.subarray(1, 33)),
      y: b64url(pub.subarray(33, 65)),
    },
    format: 'jwk',
  });
}

/** The public key of a VAPID pair as a KeyObject: tests verify the signature with it. */
export function vapidPublicKey(publicKey: string) {
  const pub = fromB64url(publicKey);
  return createPublicKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: b64url(pub.subarray(1, 33)),
      y: b64url(pub.subarray(33, 65)),
    },
    format: 'jwk',
  });
}

/** Record size of the single record: the payload is a few hundred bytes. */
const RECORD_SIZE = 4096;

/**
 * Encrypts a payload for one browser (RFC 8291 §3.4): a fresh key pair and salt every message.
 * `fixed` exists only to check the result against the example of the RFC.
 */
export function encryptPushPayload(
  plaintext: Buffer | string,
  target: Pick<PushTarget, 'p256dh' | 'auth'>,
  fixed?: { senderPrivateKey: string; salt: string },
): Buffer {
  const uaPublic = fromB64url(target.p256dh);
  const authSecret = fromB64url(target.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new InvalidSubscriptionError('p256dh');
  if (authSecret.length !== 16) throw new InvalidSubscriptionError('auth');
  const ecdh = createECDH('prime256v1');
  if (fixed) ecdh.setPrivateKey(fromB64url(fixed.senderPrivateKey));
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const salt = fixed ? fromB64url(fixed.salt) : randomBytes(16);
  const sharedSecret = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', sharedSecret, authSecret, keyInfo, 32));
  const cek = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16),
  );
  const nonce = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12),
  );
  // One record, the last: the delimiter 0x02 and no padding.
  const data = Buffer.concat([Buffer.from(plaintext), Buffer.from([2])]);
  if (data.length + 16 > RECORD_SIZE) throw new Error('push payload too large');
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, encrypted]);
}

export class InvalidSubscriptionError extends Error {
  constructor(field: string) {
    super(`invalid push subscription: ${field}`);
    this.name = 'InvalidSubscriptionError';
  }
}

/** What the push service answered: 201 accepted, 404 or 410 the subscription is gone. */
export interface PushResult {
  status: number;
}

/** Sends one encrypted message to one browser: HTTP for real, a fake in the tests. */
export interface WebPushSender {
  send(
    target: PushTarget,
    payload: string,
    options: { ttlSeconds: number; urgency: 'normal' | 'high' },
  ): Promise<PushResult>;
}

/** The real sender: one POST to the push service, never following a redirect. */
export class HttpWebPushSender implements WebPushSender {
  constructor(
    private readonly keys: VapidKeys,
    private readonly timeoutMs = 10_000,
  ) {}

  async send(
    target: PushTarget,
    payload: string,
    options: { ttlSeconds: number; urgency: 'normal' | 'high' },
  ): Promise<PushResult> {
    const response = await fetch(target.endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: {
        Authorization: vapidAuthorization(target.endpoint, this.keys),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(options.ttlSeconds),
        Urgency: options.urgency,
      },
      body: encryptPushPayload(payload, target),
    });
    // The body of an error can quote the endpoint: it is read and dropped.
    await response.arrayBuffer().catch(() => undefined);
    return { status: response.status };
  }
}

/** Development and tests: keeps what would have gone out; answers what it is told to. */
export class FakeWebPushSender implements WebPushSender {
  readonly sent: { endpoint: string; payload: unknown; ttlSeconds: number; urgency: string }[] = [];
  /** Endpoints answered with this status instead of 201 (410 = the browser unsubscribed). */
  readonly answers = new Map<string, number>();

  async send(
    target: PushTarget,
    payload: string,
    options: { ttlSeconds: number; urgency: 'normal' | 'high' },
  ): Promise<PushResult> {
    const status = this.answers.get(target.endpoint) ?? 201;
    if (status < 300)
      this.sent.push({ endpoint: target.endpoint, payload: JSON.parse(payload), ...options });
    return { status };
  }
}
