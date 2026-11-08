import { createDecipheriv, createECDH, hkdfSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  encryptPushPayload,
  generateVapidKeys,
  InvalidSubscriptionError,
  vapidAuthorization,
  vapidKeysMatch,
  vapidPublicKey,
} from './web-push';

// The example of RFC 8291 §5 and its appendix A.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  message:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

/** What the browser does: decrypts with its own private key and secret. */
function decrypt(message: Buffer, uaPrivate: string, auth: string): string {
  const salt = message.subarray(0, 16);
  const idLength = message.readUInt8(20);
  const asPublic = message.subarray(21, 21 + idLength);
  const body = message.subarray(21 + idLength);
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(Buffer.from(uaPrivate, 'base64url'));
  const secret = ecdh.computeSecret(asPublic);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), asPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', secret, Buffer.from(auth, 'base64url'), info, 32));
  const cek = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16),
  );
  const nonce = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12),
  );
  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(body.subarray(body.length - 16));
  const plain = Buffer.concat([
    decipher.update(body.subarray(0, body.length - 16)),
    decipher.final(),
  ]);
  expect(plain[plain.length - 1]).toBe(2);
  return plain.subarray(0, plain.length - 1).toString();
}

describe('web push encryption (RFC 8291)', () => {
  it('gives the example of the RFC byte for byte', () => {
    const message = encryptPushPayload(
      RFC.plaintext,
      { p256dh: RFC.uaPublic, auth: RFC.auth },
      { senderPrivateKey: RFC.asPrivate, salt: RFC.salt },
    );
    expect(message.toString('base64url')).toBe(RFC.message);
  });

  it('uses a fresh key and salt every message, and the browser reads it', () => {
    const target = { p256dh: RFC.uaPublic, auth: RFC.auth };
    const one = encryptPushPayload('{"title":"Registro"}', target);
    const two = encryptPushPayload('{"title":"Registro"}', target);
    expect(one.equals(two)).toBe(false);
    expect(decrypt(one, RFC.uaPrivate, RFC.auth)).toBe('{"title":"Registro"}');
  });

  it('refuses keys that are not a browser subscription', () => {
    expect(() => encryptPushPayload('x', { p256dh: RFC.auth, auth: RFC.auth })).toThrow(
      InvalidSubscriptionError,
    );
    expect(() => encryptPushPayload('x', { p256dh: RFC.uaPublic, auth: RFC.uaPublic })).toThrow(
      InvalidSubscriptionError,
    );
  });
});

describe('VAPID (RFC 8292)', () => {
  it('signs a JWT for the origin of the push service with the server key', () => {
    const keys = { ...generateVapidKeys(), subject: 'mailto:registro@scuola.example' };
    expect(vapidKeysMatch(keys.publicKey, keys.privateKey)).toBe(true);
    expect(vapidKeysMatch(generateVapidKeys().publicKey, keys.privateKey)).toBe(false);
    const now = new Date('2026-11-08T10:00:00Z');
    const header = vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', keys, now);
    const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, head, claims, signature, k] = match as unknown as string[];
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(Buffer.from(head as string, 'base64url').toString())).toEqual({
      typ: 'JWT',
      alg: 'ES256',
    });
    expect(JSON.parse(Buffer.from(claims as string, 'base64url').toString())).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: now.getTime() / 1000 + 12 * 3600,
      sub: 'mailto:registro@scuola.example',
    });
    const ok = verify(
      'sha256',
      Buffer.from(`${head}.${claims}`),
      { key: vapidPublicKey(keys.publicKey), dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature as string, 'base64url'),
    );
    expect(ok).toBe(true);
  });
});
