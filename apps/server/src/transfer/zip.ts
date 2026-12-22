import { once } from 'node:events';
import yauzl, { type Entry } from 'yauzl';
import { ApiError } from '../errors';

const MAX_ENTRIES = 200_000;

/** Files of a zip on disk, read one at a time. Nothing is unpacked to disk. */
export interface ZipContents {
  names: readonly string[];
  /** Fails when the file is larger than allowed, whatever the zip claims. */
  read(name: string, maxBytes: number): Promise<Uint8Array>;
  close(): void;
}

export async function openZip(path: string): Promise<ZipContents> {
  const broken = () => new ApiError('validation_failed', 'Not a readable zip file');
  const zip = await yauzl
    .openPromise(path, { lazyEntries: true, autoClose: false })
    .catch(() => Promise.reject(broken()));
  const entries = new Map<string, Entry>();
  try {
    if (zip.entryCount > MAX_ENTRIES) throw broken();
    for await (const entry of zip.eachEntry()) entries.set(entry.fileName, entry);
  } catch {
    zip.close();
    throw broken();
  }
  return {
    names: [...entries.keys()],
    async read(name, maxBytes) {
      const entry = entries.get(name);
      if (!entry) throw new ApiError('not_found', 'No such file');
      if (entry.uncompressedSize > maxBytes) {
        throw new ApiError('payload_too_large', 'File in the zip is too large');
      }
      try {
        // yauzl stops with an error when there is more data than the entry says.
        const stream = await zip.openReadStreamPromise(entry);
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer) => chunks.push(chunk));
        await once(stream, 'end');
        return Buffer.concat(chunks);
      } catch {
        throw broken();
      }
    },
    close: () => zip.close(),
  };
}
