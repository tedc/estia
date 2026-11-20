import { createHash, createHmac } from 'node:crypto';
import {
  assertStorageKey,
  assertStoragePrefix,
  type FileStorage,
  type StoredObject,
} from './file-storage';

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

type Method = 'PUT' | 'GET' | 'DELETE';

/** RFC 3986 encoding, as SigV4 wants it for the query string. */
const uriEncode = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const hmac = (key: Buffer | string, data: string) =>
  createHmac('sha256', key).update(data).digest();

/** AWS Signature Version 4 signing key (docs.aws.amazon.com, «Create a signature»). */
export function signingKey(secret: string, date: string, region: string, service: string): Buffer {
  return hmac(hmac(hmac(hmac(`AWS4${secret}`, date), region), service), 'aws4_request');
}

/**
 * Production: an S3-compatible object store (Garage, SeaweedFS, a managed EU service), with
 * path-style requests signed with SigV4. PUT never overwrites; DELETE only when the data the file
 * belongs to are erased (FUP-45); a list by prefix to find the orphans of a school.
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

  async delete(key: string): Promise<void> {
    const response = await this.request('DELETE', key);
    // 204 deleted, 404 already gone: either way the bytes are not there any more.
    if (!response.ok && response.status !== 404)
      throw new Error(`storage DELETE failed: ${response.status}`);
  }

  /** ListObjectsV2 by prefix, page after page. Keys are ours (`[a-z0-9_/]`): no entities. */
  async list(schoolPrefix: string): Promise<StoredObject[]> {
    assertStoragePrefix(schoolPrefix);
    const result: StoredObject[] = [];
    let token: string | null = null;
    do {
      const query: Record<string, string> = { 'list-type': '2', prefix: schoolPrefix };
      if (token) query['continuation-token'] = token;
      const { url, headers } = this.signed('GET', null, undefined, {}, query);
      const response = await this.fetcher(url, { method: 'GET', headers });
      if (!response.ok) throw new Error(`storage LIST failed: ${response.status}`);
      const xml = new TextDecoder().decode(await response.arrayBuffer());
      for (const [, item] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
        const key = /<Key>([^<]*)<\/Key>/.exec(item ?? '')?.[1];
        const modified = /<LastModified>([^<]*)<\/LastModified>/.exec(item ?? '')?.[1];
        if (key && modified) result.push({ key, modifiedAt: new Date(modified) });
      }
      token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
        ? (/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1] ?? null)
        : null;
    } while (token);
    return result;
  }

  /** The signed request, public for tests. A null key is the bucket itself (a list). */
  signed(
    method: Method,
    key: string | null,
    body?: Buffer,
    extra: Record<string, string> = {},
    query: Record<string, string> = {},
  ) {
    if (key !== null) assertStorageKey(key);
    const url = new URL(
      `${this.settings.endpoint.replace(/\/$/, '')}/${this.settings.bucket}${key === null ? '' : `/${key}`}`,
    );
    const canonicalQuery = Object.keys(query)
      .sort()
      .map((k) => `${uriEncode(k)}=${uriEncode(query[k] ?? '')}`)
      .join('&');
    url.search = canonicalQuery;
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
      canonicalQuery,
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

  private request(method: Method, key: string, body?: Buffer, extra: Record<string, string> = {}) {
    const { url, headers } = this.signed(method, key, body, extra);
    return this.fetcher(url, { method, headers, ...(body ? { body } : {}) });
  }
}
