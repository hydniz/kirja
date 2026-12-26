import { readPreference, writePreference } from './preferences';

type Listener = () => void;

/** A short list kept in a device preference, so it survives a restart. */
export class ListStore<T extends { id: string }> {
  private items: T[];
  private readonly listeners = new Set<Listener>();

  constructor(private readonly key: string) {
    try {
      this.items = JSON.parse(readPreference(key) ?? '[]') as T[];
    } catch {
      this.items = [];
    }
  }

  readonly list = (): readonly T[] => this.items;

  readonly subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  get(id: string): T | null {
    return this.items.find((item) => item.id === id) ?? null;
  }

  add(item: T) {
    this.save([item, ...this.items]);
  }

  update(id: string, changes: Partial<T>) {
    this.save(this.items.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  remove(id: string) {
    this.save(this.items.filter((item) => item.id !== id));
  }

  /** Empties what is in memory, the stored list is removed with the preferences. */
  forget() {
    this.items = [];
    for (const listener of this.listeners) listener();
  }

  private save(items: T[]) {
    this.items = items;
    writePreference(this.key, JSON.stringify(items));
    for (const listener of this.listeners) listener();
  }
}

const stores = new Map<string, ListStore<{ id: string }>>();

export function forgetLists() {
  for (const store of stores.values()) store.forget();
}

/** One store per key, shared by every screen. */
export function listStore<T extends { id: string }>(key: string): ListStore<T> {
  let store = stores.get(key);
  if (!store) {
    store = new ListStore(key);
    stores.set(key, store);
  }
  return store as unknown as ListStore<T>;
}
