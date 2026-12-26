import { access, mkdir, readFile, rm, statfs, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Where photo files live. Keys are random and never come from a user. */
export interface MediaStorage {
  put(key: string, name: string, data: Uint8Array): Promise<void>;
  get(key: string, name: string): Promise<Uint8Array | null>;
  has(key: string, name: string): Promise<boolean>;
  remove(key: string): Promise<void>;
  /** Room on the disk, null when it cannot be told. */
  space(): Promise<{ freeBytes: number; totalBytes: number } | null>;
}

const KEY = /^[a-f0-9]{32}$/;
const NAME = /^\d+\.(webp|jpg)$/;

export class DiskStorage implements MediaStorage {
  constructor(private readonly root: string) {}

  async put(key: string, name: string, data: Uint8Array): Promise<void> {
    await mkdir(this.folder(key), { recursive: true });
    await writeFile(this.file(key, name), data);
  }

  async get(key: string, name: string): Promise<Uint8Array | null> {
    return readFile(this.file(key, name)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
  }

  async has(key: string, name: string): Promise<boolean> {
    return access(this.file(key, name)).then(
      () => true,
      () => false,
    );
  }

  async remove(key: string): Promise<void> {
    await rm(this.folder(key), { recursive: true, force: true });
  }

  async space() {
    try {
      await mkdir(this.root, { recursive: true });
      const { bavail, blocks, bsize } = await statfs(this.root);
      return { freeBytes: bavail * bsize, totalBytes: blocks * bsize };
    } catch {
      return null;
    }
  }

  private folder(key: string): string {
    if (!KEY.test(key)) throw new Error('Invalid storage key');
    // Two levels keep folders small when there are many photos.
    return path.join(this.root, key.slice(0, 2), key);
  }

  private file(key: string, name: string): string {
    if (!NAME.test(name)) throw new Error('Invalid file name');
    return path.join(this.folder(key), name);
  }
}
