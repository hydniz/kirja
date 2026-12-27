import { api, type AuthResponse, type MetaResponse } from '@kirja/contracts';
import { ApiClient } from '@/data/api-client';
import { LocalDatabase, type MetaValues } from '@/data/database';
import { openExpoDriver } from '@/data/expo-driver';
import { mediaFiles } from '@/data/media-files';
import { MediaQueue } from '@/data/media-queue';
import { SyncEngine } from '@/data/sync-engine';
import { clearImageCache } from '@/lib/image-cache';
import { platform } from '@/lib/platform';
import { forgetLists } from '@/lib/list-store';
import { tipsOnDevice } from '@/lib/tips-on-device';
import { clearPreferences, readPreference, writePreference } from '@/lib/preferences';
import { tokenStore } from './token-store';

type User = MetaValues['user'];
export interface Session {
  user: User | null;
  setupDone: boolean;
  /** Signed out from another device, which also removed the data here. */
  endedElsewhere: boolean;
}

/** Belongs to the device. Everything else, such as notes of a dish on the stove, to the person. */
const DEVICE_PREFERENCES = [
  'theme',
  'display',
  'language',
  'server',
  'server:features',
  'speech:service',
];

/** Everything that lives as long as the app: database, connection and who is signed in. */
export class Runtime {
  private session: Session;
  private readonly listeners = new Set<() => void>();
  private leaving: Promise<void> | null = null;

  private constructor(
    readonly db: LocalDatabase,
    readonly api: ApiClient,
    readonly media: MediaQueue,
    readonly sync: SyncEngine,
    session: Session,
  ) {
    this.session = session;
    sync.subscribe(() => {
      if (!sync.status().mustForget || !this.session.user || this.leaving) return;
      // What could not be removed now is tried again with the next sync.
      this.leave(true).catch((error: unknown) => console.error('Could not remove data', error));
    });
  }

  static async open(): Promise<Runtime> {
    const db = await LocalDatabase.open(await openExpoDriver('kirja.db'), platform);
    const client = new ApiClient({
      baseUrl: tokenStore ? (readPreference('server') ?? '') : '',
      tokens: tokenStore,
    });
    const media = new MediaQueue(db, client, mediaFiles);
    const user = await db.readMeta('user');
    const setupDone = (await db.readMeta('setupDone')) ?? false;
    const sync = new SyncEngine(db, client, media);
    return new Runtime(db, client, media, sync, { user, setupDone, endedElsewhere: false });
  }

  readonly getSession = (): Session => this.session;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Asks a server who it is, before anything is stored. */
  static async inspect(address: string): Promise<MetaResponse> {
    return new ApiClient({ baseUrl: address, tokens: tokenStore }).call(api.meta, {
      timeoutMs: 8000,
    });
  }

  connect(address: string): void {
    this.api.baseUrl = address;
    writePreference('server', address);
  }

  async enter({ user, tokens }: AuthResponse, setupDone: boolean): Promise<void> {
    const previous = await this.db.readMeta('user');
    if (previous && previous.id !== user.id) await this.forget();
    await this.api.setTokens(tokens);
    await this.db.write(async (tx) => {
      await tx.setMeta('user', user);
      await tx.setMeta('setupDone', setupDone);
    });
    // The first screens need the household and settings. Without them the app would look empty.
    await this.sync.run();
    this.setSession({ user, setupDone, endedElsewhere: false });
  }

  /** The same person with another name or address. */
  async changeUser(user: User): Promise<void> {
    await this.db.write((tx) => tx.setMeta('user', user));
    this.setSession({ ...this.session, user });
  }

  async finishSetup(): Promise<void> {
    await this.db.write((tx) => tx.setMeta('setupDone', true));
    this.setSession({ ...this.session, setupDone: true });
  }

  /** Removes all data of the user from this device. */
  leave(endedElsewhere = false): Promise<void> {
    this.leaving ??= (async () => {
      await this.forget();
      await this.api.setTokens(null);
      this.setSession({ user: null, setupDone: false, endedElsewhere });
    })().finally(() => {
      this.leaving = null;
    });
    return this.leaving;
  }

  private async forget(): Promise<void> {
    await this.db.wipe();
    await mediaFiles.clear();
    await clearImageCache();
    forgetLists();
    clearPreferences(DEVICE_PREFERENCES);
    tipsOnDevice.set([]);
  }

  private setSession(session: Session): void {
    this.session = session;
    for (const listener of this.listeners) listener();
  }
}
