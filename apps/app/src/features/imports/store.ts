import type { AiInput, AiResult } from '@kirja/contracts';
import { readPreference, writePreference } from '@/lib/preferences';

export type ImportKind = 'photo' | 'url' | 'text';
export type ImportResult = AiResult<'import_text'> & { url?: string };
export type Page = AiInput<'import_photo'>['pages'][number];

/** A recipe being read. Kept on the device until it is saved or removed. */
export interface PendingImport {
  id: string;
  kind: ImportKind;
  createdAt: number;
  language: string;
  pages: Page[];
  url: string;
  text: string;
  jobId: string | null;
  /** waiting: photos are not uploaded yet or the server was not reachable. */
  state: 'waiting' | 'reading' | 'ready' | 'failed';
  error: string | null;
  result: ImportResult | null;
  model: string | null;
}

type Listener = () => void;

/** Imports of one user on this device, in a preference so they survive a restart. */
export class ImportStore {
  private items: PendingImport[];
  private readonly listeners = new Set<Listener>();

  constructor(private readonly key: string) {
    try {
      this.items = JSON.parse(readPreference(key) ?? '[]') as PendingImport[];
    } catch {
      this.items = [];
    }
  }

  readonly list = (): readonly PendingImport[] => this.items;

  readonly subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  get(id: string) {
    return this.items.find((item) => item.id === id) ?? null;
  }

  add(item: PendingImport) {
    this.save([item, ...this.items]);
  }

  update(id: string, changes: Partial<PendingImport>) {
    this.save(this.items.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  remove(id: string) {
    this.save(this.items.filter((item) => item.id !== id));
  }

  private save(items: PendingImport[]) {
    this.items = items;
    writePreference(this.key, JSON.stringify(items));
    for (const listener of this.listeners) listener();
  }
}

const stores = new Map<string, ImportStore>();

export function importStore(userId: string): ImportStore {
  let store = stores.get(userId);
  if (!store) {
    store = new ImportStore(`imports:${userId}`);
    stores.set(userId, store);
  }
  return store;
}
