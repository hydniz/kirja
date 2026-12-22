import { randomBytes } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db/database';
import { media, mediaFiles } from '../db/schema';
import { ApiError } from '../errors';
import { updateRow } from '../sync/store';
import { processImage } from './images';
import type { MediaStorage } from './storage';

/** Keeps the file of a photo the user has described before. Returns false when it is here already. */
export async function storePhoto(
  { db, storage }: { db: Db; storage: MediaStorage },
  userId: string,
  mediaId: string,
  data: Uint8Array,
): Promise<boolean> {
  const [row] = await db
    .select({ uploadedAt: media.uploadedAt })
    .from(media)
    .where(and(eq(media.id, mediaId), eq(media.ownerUserId, userId), isNull(media.deletedAt)));
  // The row comes first through sync, it says who may see the photo.
  if (!row) throw new ApiError('not_found', 'Unknown photo');
  // The answer to an earlier upload got lost. The photo is here already.
  if (row.uploadedAt !== null) return false;

  const { files, ...details } = await processImage(data);
  const fileKey = randomBytes(16).toString('hex');
  await Promise.all(files.map((file) => storage.put(fileKey, file.name, file.data)));
  const stored = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(mediaFiles)
      .values({ mediaId, fileKey })
      .onConflictDoNothing()
      .returning();
    if (inserted.length === 0) return false;
    await updateRow(tx, 'media', mediaId, { ...details, uploadedAt: Date.now() });
    return true;
  });
  if (!stored) await storage.remove(fileKey);
  return stored;
}
