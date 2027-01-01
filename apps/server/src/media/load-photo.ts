import { eq } from 'drizzle-orm';
import type { Db } from '../db/database';
import { mediaFiles } from '../db/schema';
import type { MediaStorage } from './storage';

/** The file of a photo in one size. Who may see it is decided before. */
export async function loadPhoto(
  db: Db,
  storage: MediaStorage,
  mediaId: string,
  name: string,
): Promise<Uint8Array | null> {
  const [file] = await db.select().from(mediaFiles).where(eq(mediaFiles.mediaId, mediaId));
  return file ? storage.get(file.fileKey, name) : null;
}
