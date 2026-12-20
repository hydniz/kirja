import { isNull } from 'drizzle-orm';
import { eq } from 'drizzle-orm';
import { createContext, use, useMemo, type ReactNode } from 'react';
import { localMedia } from '@/data/schema';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';

export interface PhotoInfo {
  id: string;
  blurhash: string | null;
  width: number | null;
  height: number | null;
  /** The server has the file. */
  isUploaded: boolean;
  localUri: string | null;
  /** Why the server refused it for good. */
  failure: string | null;
}

const PhotoContext = createContext<ReadonlyMap<string, PhotoInfo>>(new Map());

/** One query for all photos, so that long lists do not need one per row. */
export function PhotoProvider({ children }: { children: ReactNode }) {
  const { media } = tables;
  const rows = useLive(['photos'], (orm) =>
    orm
      .select({
        id: media.id,
        blurhash: media.blurhash,
        width: media.width,
        height: media.height,
        uploadedAt: media.uploadedAt,
        localUri: localMedia.uri,
        failure: localMedia.code,
      })
      .from(media)
      .leftJoin(localMedia, eq(localMedia.mediaId, media.id))
      .where(isNull(media.deletedAt)),
  );
  const photos = useMemo(
    () =>
      new Map(
        rows?.map(({ uploadedAt, ...row }) => [
          row.id,
          { ...row, isUploaded: uploadedAt !== null },
        ]),
      ),
    [rows],
  );
  return <PhotoContext value={photos}>{children}</PhotoContext>;
}

export const usePhoto = (mediaId: string | null): PhotoInfo | undefined =>
  use(PhotoContext).get(mediaId ?? '');
