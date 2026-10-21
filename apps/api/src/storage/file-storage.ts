/**
 * Where attachment bytes live. Keys are made by the server (`<school>/<attachment id>`), never
 * from a name a user typed. Files are written once and never overwritten or deleted.
 */
export interface FileStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
}

export const STORAGE_KEY = /^[a-z0-9_]+\/[a-z0-9_]+$/;

export function assertStorageKey(key: string): void {
  if (!STORAGE_KEY.test(key)) throw new Error(`invalid storage key: ${key}`);
}
