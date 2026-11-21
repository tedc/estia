import { mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import {
  assertStorageKey,
  assertStoragePrefix,
  type FileStorage,
  type StoredObject,
} from './file-storage';

/** Development: files in a local folder. The key is checked and the path kept inside the root. */
export class LocalStorage implements FileStorage {
  private readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
  }

  async put(key: string, body: Buffer): Promise<void> {
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    // `wx`: never overwrite a file already written.
    await writeFile(path, body, { flag: 'wx' });
  }

  async get(key: string): Promise<Buffer> {
    return readFile(this.pathOf(key));
  }

  async delete(key: string): Promise<void> {
    await unlink(this.pathOf(key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }

  async list(schoolPrefix: string): Promise<StoredObject[]> {
    assertStoragePrefix(schoolPrefix);
    const [school, start = ''] = schoolPrefix.split('/') as [string, string?];
    const folder = this.pathOf(`${school}/x`).slice(0, -2);
    const names = await readdir(folder).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [] as string[];
      throw error;
    });
    const result: StoredObject[] = [];
    for (const name of names) {
      const key = `${school}/${name}`;
      if (!name.startsWith(start) || !/^[a-z0-9_]+$/.test(name)) continue;
      const info = await stat(this.pathOf(key));
      if (info.isFile()) result.push({ key, modifiedAt: info.mtime });
    }
    return result;
  }

  private pathOf(key: string): string {
    assertStorageKey(key);
    const path = resolve(this.root, key);
    if (!path.startsWith(this.root + sep)) throw new Error('storage path outside the root');
    return path;
  }
}
