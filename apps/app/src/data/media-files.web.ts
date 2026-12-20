import type { MediaFiles } from './media-queue';

/** Photos are kept in IndexedDB, because the SQLite file is no good place for large blobs. */
const STORE = 'photos';

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('kirja', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB is not available'));
  });
  return opening;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const transaction = (await open()).transaction(STORE, mode);
  const request = action(transaction.objectStore(STORE));
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB failed'));
  });
}

export const mediaFiles: MediaFiles = {
  async keep(mediaId, source) {
    const blob = await (await fetch(source)).blob();
    await run('readwrite', (store) => store.put(blob, mediaId));
    return mediaId;
  },
  async append(form, mediaId, uri) {
    const blob = await run<Blob | undefined>('readonly', (store) => store.get(uri));
    if (blob) form.append(mediaId, blob, `${mediaId}.jpg`);
    return blob !== undefined;
  },
  async remove(uri) {
    await run('readwrite', (store) => store.delete(uri));
  },
  async clear() {
    await run('readwrite', (store) => store.clear());
  },
};
