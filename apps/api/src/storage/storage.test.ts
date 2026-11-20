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

  it('deletes for good, twice without error, and lists a school by prefix (FUP-45)', async () => {
    const storage = new LocalStorage(await mkdtemp(join(tmpdir(), 'registro-storage-')));
    await storage.put('sch_a/mad_1', Buffer.from('cv'));
    await storage.put('sch_a/att_2', Buffer.from('allegato'));
    await storage.put('sch_b/mad_3', Buffer.from('altra scuola'));
    expect((await storage.list('sch_a/mad_')).map((o) => o.key)).toEqual(['sch_a/mad_1']);
    expect((await storage.list('sch_a/')).map((o) => o.key).sort()).toEqual([
      'sch_a/att_2',
      'sch_a/mad_1',
    ]);
    expect(await storage.list('sch_z/')).toEqual([]);
    await storage.delete('sch_a/mad_1');
    await storage.delete('sch_a/mad_1');
    await expect(storage.get('sch_a/mad_1')).rejects.toThrow(/ENOENT/);
    expect((await storage.list('sch_a/mad_')).length).toBe(0);
    await expect(storage.delete('../x')).rejects.toThrow(/invalid storage key/);
    await expect(storage.list('../')).rejects.toThrow(/invalid storage prefix/);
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

  it('deletes (404 is already gone) and lists by prefix page after page', async () => {
    const calls: { url: string; method: string; headers: Record<string, string> }[] = [];
    const pages = [
      '<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>t+2/</NextContinuationToken><Contents><Key>sch_a/mad_1</Key><LastModified>2026-11-01T10:00:00.000Z</LastModified></Contents></ListBucketResult>',
      '<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>sch_a/mad_2</Key><LastModified>2026-11-02T10:00:00.000Z</LastModified></Contents></ListBucketResult>',
    ];
    let status = 204;
    const storage = new S3Storage(
      {
        endpoint: 'https://s3.example.eu/',
        region: 'eu-south-1',
        bucket: 'registro',
        accessKeyId: 'AKIDEXAMPLE',
        secretAccessKey: 'segreto',
      },
      async (url, init) => {
        calls.push({ url, method: init.method, headers: init.headers });
        const body = init.method === 'GET' ? (pages.shift() ?? '') : '';
        return {
          ok: status >= 200 && status < 300,
          status,
          arrayBuffer: async () => new TextEncoder().encode(body).buffer,
        };
      },
      () => new Date('2026-10-21T10:00:00Z'),
    );
    await storage.delete('sch_a/mad_1');
    expect(calls[0]).toMatchObject({
      url: 'https://s3.example.eu/registro/sch_a/mad_1',
      method: 'DELETE',
    });
    status = 404;
    await storage.delete('sch_a/mad_1');
    status = 500;
    await expect(storage.delete('sch_a/mad_1')).rejects.toThrow(/DELETE failed: 500/);
    status = 200;
    const listed = await storage.list('sch_a/mad_');
    expect(listed).toEqual([
      { key: 'sch_a/mad_1', modifiedAt: new Date('2026-11-01T10:00:00.000Z') },
      { key: 'sch_a/mad_2', modifiedAt: new Date('2026-11-02T10:00:00.000Z') },
    ]);
    expect(calls[3]?.url).toBe('https://s3.example.eu/registro?list-type=2&prefix=sch_a%2Fmad_');
    // The continuation token is encoded as SigV4 wants it (RFC 3986), in sorted order.
    expect(calls[4]?.url).toBe(
      'https://s3.example.eu/registro?continuation-token=t%2B2%2F&list-type=2&prefix=sch_a%2Fmad_',
    );
  });
});
