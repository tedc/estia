import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LocalStorage } from './local';
import { S3Storage, signingKey } from './s3';

describe('LocalStorage', () => {
  it('writes once, reads back, refuses keys that are paths', async () => {
    const storage = new LocalStorage(await mkdtemp(join(tmpdir(), 'registro-storage-')));
    await storage.put('sch_a/att_b', Buffer.from('ciao'));
    expect((await storage.get('sch_a/att_b')).toString()).toBe('ciao');
    await expect(storage.put('sch_a/att_b', Buffer.from('altro'))).rejects.toThrow(/EEXIST/);
    await expect(storage.get('../etc/passwd')).rejects.toThrow(/invalid storage key/);
    await expect(storage.put('sch_a/../../x', Buffer.from('x'))).rejects.toThrow(
      /invalid storage key/,
    );
  });
});

describe('S3Storage', () => {
  it('derives the SigV4 signing key of the AWS example', () => {
    expect(
      signingKey(
        'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
        '20120215',
        'us-east-1',
        'iam',
      ).toString('hex'),
    ).toBe('f4780e2d9f65fa895f9c67b32ce1baf0b0d8a43505a000a1a9e090d414db404d');
  });

  it('signs path-style requests and never overwrites', async () => {
    const calls: { url: string; method: string; headers: Record<string, string> }[] = [];
    const storage = new S3Storage(
      {
        endpoint: 'https://s3.example.eu',
        region: 'eu-south-1',
        bucket: 'registro',
        accessKeyId: 'AKIDEXAMPLE',
        secretAccessKey: 'segreto',
      },
      async (url, init) => {
        calls.push({ url, method: init.method, headers: init.headers });
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => new TextEncoder().encode('ciao').buffer,
        };
      },
      () => new Date('2026-10-21T10:00:00Z'),
    );
    await storage.put('sch_a/att_b', Buffer.from('ciao'), 'application/pdf');
    expect((await storage.get('sch_a/att_b')).toString()).toBe('ciao');
    expect(calls[0]).toMatchObject({
      url: 'https://s3.example.eu/registro/sch_a/att_b',
      method: 'PUT',
    });
    expect(calls[0]?.headers['if-none-match']).toBe('*');
    expect(calls[0]?.headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20261021\/eu-south-1\/s3\/aws4_request, SignedHeaders=content-type;host;if-none-match;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect(calls[1]?.headers['x-amz-date']).toBe('20261021T100000Z');
  });
});
