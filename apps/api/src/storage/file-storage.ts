/**
 * Where attachment bytes live. Keys are made by the server (`<school>/<attachment id>`), never
 * from a name a user typed. Files are written once and never overwritten. They are deleted only
 * when the data they belong to are erased (FUP-45: the curriculum of an erased MAD), never to
 * change an act.
 */
export interface FileStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  /** Removes the bytes for good. A key already gone is not an error: erasing twice is safe. */
  delete(key: string): Promise<void>;
  /** The keys under `<school>/<prefix>`, with when they were written: to find orphans. */
  list(schoolPrefix: string): Promise<StoredObject[]>;
}

export interface StoredObject {
  key: string;
  modifiedAt: Date;
}

export const STORAGE_KEY = /^[a-z0-9_]+\/[a-z0-9_]+$/;

/** `<school>/` or `<school>/<start of the id>`: what `list` accepts. */
export const STORAGE_PREFIX = /^[a-z0-9_]+\/[a-z0-9_]*$/;

export function assertStorageKey(key: string): void {
  if (!STORAGE_KEY.test(key)) throw new Error(`invalid storage key: ${key}`);
}

export function assertStoragePrefix(prefix: string): void {
  if (!STORAGE_PREFIX.test(prefix)) throw new Error(`invalid storage prefix: ${prefix}`);
}
