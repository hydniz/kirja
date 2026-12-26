import { api, mediaVariantSchema, type UploadResponse } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { mediaFiles } from '../db/schema';
import { ApiError, errorJson } from '../errors';
import { identify, requireSameOrigin } from '../http';
import { findPage } from '../media/page-edges';
import { storePhoto } from '../media/store-photo';
import { canSee, loadAccess } from '../policy';
import type { RouteDeps } from './deps';

const MAX_FILES = 20;
const MEGABYTE = 1024 * 1024;

export function mediaRoutes(app: Hono, deps: RouteDeps) {
  const { db, config, sessions, storage, notifier, handle } = deps;
  const maxFile = config.MAX_UPLOAD_MB * MEGABYTE;

  async function loadPhoto(mediaId: string, name: string): Promise<Uint8Array | null> {
    const [file] = await db.select().from(mediaFiles).where(eq(mediaFiles.mediaId, mediaId));
    return file ? storage.get(file.fileKey, name) : null;
  }

  app.post(
    '/api/media',
    bodyLimit({
      maxSize: Math.max(64 * MEGABYTE, maxFile + MEGABYTE),
      onError: (c) => errorJson(c, 'payload_too_large', 'Upload is too large'),
    }),
    async (c) => {
      requireSameOrigin(c, config);
      const { userId } = await identify(c, db, sessions);
      const form = await c.req.formData().catch(() => {
        throw new ApiError('bad_request', 'Expected a multipart upload');
      });
      const files = [...form.entries()].filter(
        (entry): entry is [string, File] => typeof entry[1] !== 'string',
      );
      if (files.length === 0 || files.length > MAX_FILES) {
        throw new ApiError('bad_request', `Expected 1 to ${MAX_FILES} files`);
      }

      const results: UploadResponse['results'] = [];
      // One after the other: decoding several large photos at once needs a lot of memory.
      for (const [id, file] of files) {
        try {
          if (file.size > maxFile) throw new ApiError('payload_too_large', 'Photo is too large');
          await storePhoto(deps, userId, id, new Uint8Array(await file.arrayBuffer()));
          results.push({ id, ok: true, code: null });
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          results.push({ id, ok: false, code: error.code });
        }
      }
      notifier.notify();
      return c.json({ results } satisfies UploadResponse);
    },
  );

  // Before the photos themselves, whose addresses look alike.
  handle(api.photoPage, async ({ userId, params }) => {
    const photo =
      (await canSee(db, await loadAccess(db, userId), 'media', params.id)) &&
      (await loadPhoto(params.id, '960.jpg'));
    if (!photo) throw new ApiError('not_found', 'No such photo');
    return { crop: await findPage(photo) };
  });

  app.get('/api/media/:id/:variant', async (c) => {
    const { userId } = await identify(c, db, sessions);
    const id = c.req.param('id');
    const variant = mediaVariantSchema.safeParse(c.req.param('variant'));
    if (!variant.success || !(await canSee(db, await loadAccess(db, userId), 'media', id))) {
      throw new ApiError('not_found', 'No such photo');
    }
    const webp = c.req.header('Accept')?.includes('image/webp') ?? false;
    const data = await loadPhoto(id, `${variant.data}.${webp ? 'webp' : 'jpg'}`);
    if (!data) throw new ApiError('not_found', 'No such photo');
    return c.body(new Uint8Array(data), 200, {
      'Content-Type': webp ? 'image/webp' : 'image/jpeg',
      // A photo never changes. Private, because only some users may see it.
      'Cache-Control': 'private, max-age=31536000, immutable',
      Vary: 'Accept, Authorization, Cookie',
    });
  });
}
