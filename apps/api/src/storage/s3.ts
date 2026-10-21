import { createHash, createHmac } from 'node:crypto';
import { assertStorageKey, type FileStorage } from './file-storage';

export interface S3Settings {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: Buffer },
) => Promise<{
  ok: boolean;
  status: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
}>;

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const hmac = (key: Buffer | string, data: string) =>
  createHmac('sha256', key).update(data).digest();

/** AWS Signature Version 4 signing key (docs.aws.amazon.com, «Create a signature»). */
export function signingKey(secret: string, date: string, region: string, service: string): Buffer {
  return hmac(hmac(hmac(hmac(`AWS4${secret}`, date), region), service), 'aws4_request');
}

/**
 * Production: an S3-compatible object store (Garage, SeaweedFS, a managed EU service), with
 * path-style requests signed with SigV4. Only PUT and GET: files are never deleted from here.
 */
export class S3Storage implements FileStorage {
  constructor(
    private readonly settings: S3Settings,
    private readonly fetcher: Fetch = fetch as unknown as Fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    const response = await this.request('PUT', key, body, {
      'content-type': contentType,
      'if-none-match': '*',
    });
    if (!response.ok) throw new Error(`storage PUT failed: ${response.status}`);
  }

  async get(key: string): Promise<Buffer> {
    const response = await this.request('GET', key);
    if (!response.ok) throw new Error(`storage GET failed: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }

  /** The signed request, public for tests. */
  signed(method: 'PUT' | 'GET', key: string, body?: Buffer, extra: Record<string, string> = {}) {
    assertStorageKey(key);
    const url = new URL(
      `${this.settings.endpoint.replace(/\/$/, '')}/${this.settings.bucket}/${key}`,
    );
    const stamp = this.now()
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
    const day = stamp.slice(0, 8);
    const payloadHash = sha256(body ?? '');
    const headers: Record<string, string> = {
      host: url.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': stamp,
      ...extra,
    };
    const names = Object.keys(headers).sort();
    const canonical = [
      method,
      url.pathname,
      '',
      ...names.map((n) => `${n}:${headers[n]?.trim()}`),
      '',
      names.join(';'),
      payloadHash,
    ].join('\n');
    const scope = `${day}/${this.settings.region}/s3/aws4_request`;
    const toSign = ['AWS4-HMAC-SHA256', stamp, scope, sha256(canonical)].join('\n');
    const signature = createHmac(
      'sha256',
      signingKey(this.settings.secretAccessKey, day, this.settings.region, 's3'),
    )
      .update(toSign)
      .digest('hex');
    headers.authorization = `AWS4-HMAC-SHA256 Credential=${this.settings.accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`;
    return { url: url.toString(), headers };
  }

  private request(
    method: 'PUT' | 'GET',
    key: string,
    body?: Buffer,
    extra: Record<string, string> = {},
  ) {
    const { url, headers } = this.signed(method, key, body, extra);
    return this.fetcher(url, { method, headers, ...(body ? { body } : {}) });
  }
}
