import { and, eq, gt, inArray } from 'drizzle-orm';
import type { ApiClient } from './api-client';
import { UNSENT, type LocalDatabase } from './database';
import { localMedia } from './schema';
import { tables } from './tables';

/** Keeps photo files on this device. Browsers and phones store them differently. */
export interface MediaFiles {
  /** Copies a picked or taken photo to a place that lasts, and returns its address. */
  keep(mediaId: string, source: string): Promise<string>;
  /** Address an image can be shown from, null if the file is gone. */
  show(uri: string): Promise<string | null>;
  /** Adds the file to an upload. False if it is gone. */
  append(form: FormData, mediaId: string, uri: string): Promise<boolean>;
  remove(uri: string): Promise<void>;
  clear(): Promise<void>;
}

/** Few at a time, so that a bad connection does not lose much progress. */
const PHOTOS_PER_REQUEST = 3;

export class MediaQueue {
  constructor(
    private readonly db: LocalDatabase,
    private readonly api: ApiClient,
    private readonly files: MediaFiles,
  ) {}

  /** Keeps a photo and creates its row. It is sent with the next sync. */
  async add(source: string, recipeId: string | null): Promise<string> {
    const user = await this.db.readMeta('user');
    if (!user) throw new Error('Nobody is signed in');
    const mediaId = this.db.platform.newId();
    const uri = await this.files.keep(mediaId, source);
    await this.db.write(async (tx) => {
      await tx.insert('media', {
        id: mediaId,
        ownerUserId: user.id,
        recipeId,
        kind: 'photo',
        width: null,
        height: null,
        blurhash: null,
        takenAt: null,
        uploadedAt: null,
        copiedFromMediaId: null,
      });
      await tx.orm.insert(localMedia).values({ mediaId, uri, state: 'pending' });
      tx.touch('local_media');
    });
    return mediaId;
  }

  /** Returns whether anything was uploaded. */
  async uploadPending(): Promise<boolean> {
    let uploaded = false;
    for (;;) {
      const batch = await this.db.orm
        .select({ mediaId: localMedia.mediaId, uri: localMedia.uri })
        .from(localMedia)
        .innerJoin(tables.media, eq(tables.media.id, localMedia.mediaId))
        .where(and(eq(localMedia.state, 'pending'), gt(tables.media.serverRev, 0)))
        .limit(PHOTOS_PER_REQUEST);
      if (batch.length === 0) return uploaded;

      const form = new FormData();
      const sent: string[] = [];
      for (const { mediaId, uri } of batch) {
        if (await this.files.append(form, mediaId, uri)) sent.push(mediaId);
        else await this.finish(mediaId, 'file_missing');
      }
      if (sent.length === 0) continue;
      const { results } = await this.api.upload(form);
      for (const { id, ok, code } of results) await this.finish(id, ok ? null : code);
      uploaded = true;
    }
  }

  /** Sends photos once more that were refused. The others are left alone. */
  async retry(mediaIds: readonly string[]): Promise<void> {
    const failed = await this.db.orm
      .select({ mediaId: localMedia.mediaId })
      .from(localMedia)
      .where(and(eq(localMedia.state, 'failed'), inArray(localMedia.mediaId, [...mediaIds])));
    for (const { mediaId } of failed) await this.setState(mediaId, 'pending', null);
  }

  private finish(mediaId: string, code: string | null): Promise<void> {
    return this.setState(mediaId, code === null ? 'done' : 'failed', code);
  }

  private async setState(
    mediaId: string,
    state: 'pending' | 'done' | 'failed',
    code: string | null,
  ) {
    await this.db.write(async (tx) => {
      await tx.orm.update(localMedia).set({ state, code }).where(eq(localMedia.mediaId, mediaId));
      tx.touch('local_media');
      // A photo tried again waits for the next sync like any other change.
      if (state === 'pending') tx.touch(UNSENT);
    });
  }
}
