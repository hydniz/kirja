import { api } from '@kirja/contracts';
import { and, eq, isNull } from 'drizzle-orm';
import type { Hono } from 'hono';
import type { Db } from '../db/database';
import { media, mediaFiles, recipeMedia, recipeVariants, shareLinks, users } from '../db/schema';
import { ApiError } from '../errors';
import { OK } from '../http';
import { newId, randomToken } from '../ids';
import { loadAccess, mayWriteRecipe } from '../policy';
import { loadSharedRecipe } from '../share/load';
import { gonePage, recipePage } from '../share/page';
import { webFonts } from '../share/fonts';
import type { RouteDeps } from './deps';

type Link = typeof shareLinks.$inferSelect;

/** A link is only as good as the access of the person who made it. */
async function isAlive(db: Db, link: Link): Promise<boolean> {
  const [creator] = await db
    .select({ disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, link.createdByUserId));
  if (!creator || creator.disabledAt !== null) return false;
  const access = await loadAccess(db, link.createdByUserId);
  if (!(await mayWriteRecipe(db, access, link.recipeId))) return false;
  const [variant] = await db
    .select({ id: recipeVariants.id })
    .from(recipeVariants)
    .where(and(eq(recipeVariants.id, link.variantId), isNull(recipeVariants.deletedAt)));
  return variant !== undefined;
}

const shown = ({ id, variantId, token, createdAt }: Link) => ({ id, variantId, token, createdAt });

/** Read-only pages for people without an account, made and ended by those who may edit a recipe. */
export function shareRoutes(app: Hono, { handle, db, storage, config }: RouteDeps) {
  async function requireRecipe(userId: string, recipeId: string) {
    if (!(await mayWriteRecipe(db, await loadAccess(db, userId), recipeId))) {
      throw new ApiError('not_found', 'No such recipe');
    }
  }

  handle(api.shareLinks, async ({ params, userId }) => {
    await requireRecipe(userId, params.id);
    const rows = await db.select().from(shareLinks).where(eq(shareLinks.recipeId, params.id));
    const alive = await Promise.all(rows.map((row) => isAlive(db, row)));
    return { links: rows.filter((_, index) => alive[index]).map(shown) };
  });

  handle(api.createShareLink, async ({ params, body, userId }) => {
    await requireRecipe(userId, params.id);
    const [variant] = await db
      .select({ id: recipeVariants.id })
      .from(recipeVariants)
      .where(
        and(
          eq(recipeVariants.id, body.variantId),
          eq(recipeVariants.recipeId, params.id),
          isNull(recipeVariants.deletedAt),
        ),
      );
    if (!variant) throw new ApiError('not_found', 'No such variant');
    const find = () => db.select().from(shareLinks).where(eq(shareLinks.variantId, body.variantId));
    const [known] = await find();
    if (known) {
      if (await isAlive(db, known)) return shown(known);
      // Made by someone who left. A new one must not bring the old address back to life.
      await db.delete(shareLinks).where(eq(shareLinks.id, known.id));
    }
    await db
      .insert(shareLinks)
      .values({
        id: newId(),
        token: randomToken(),
        recipeId: params.id,
        variantId: body.variantId,
        createdByUserId: userId,
        createdAt: Date.now(),
      })
      .onConflictDoNothing();
    return shown((await find())[0]!);
  });

  handle(api.removeShareLink, async ({ params, userId }) => {
    const [link] = await db.select().from(shareLinks).where(eq(shareLinks.id, params.id));
    if (!link) throw new ApiError('not_found', 'No such link');
    await requireRecipe(userId, link.recipeId);
    await db.delete(shareLinks).where(eq(shareLinks.id, link.id));
    return OK;
  });

  async function linkOf(token: string): Promise<Link | null> {
    const [link] = await db.select().from(shareLinks).where(eq(shareLinks.token, token));
    return link && (await isAlive(db, link)) ? link : null;
  }
  const fonts = webFonts(config.WEB_ROOT);

  app.get('/share/:token', async (c) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex');
    const wanted = [c.req.query('lang'), ...languagesOf(c.req.header('Accept-Language'))];
    const preferred = wanted.filter((value) => value !== undefined);
    const token = c.req.param('token');
    const link = await linkOf(token);
    const recipe = link && (await loadSharedRecipe(db, link, preferred));
    if (!recipe) return c.html(gonePage(preferred, await fonts), 404);
    const address = `${config.PUBLIC_URL.replace(/\/$/, '')}/share/${token}`;
    return c.html(recipePage(recipe, address, await fonts));
  });

  app.get('/share/:token/photo/:id/:size', async (c) => {
    const link = await linkOf(c.req.param('token'));
    const size = c.req.param('size');
    if (!link || (size !== '960' && size !== '1920')) return c.notFound();
    const [file] = await db
      .select({ fileKey: mediaFiles.fileKey })
      .from(recipeMedia)
      .innerJoin(media, eq(media.id, recipeMedia.mediaId))
      .innerJoin(mediaFiles, eq(mediaFiles.mediaId, recipeMedia.mediaId))
      .where(
        and(
          eq(recipeMedia.recipeId, link.recipeId),
          eq(recipeMedia.mediaId, c.req.param('id')),
          // Photographed book pages are for the household only.
          eq(recipeMedia.role, 'gallery'),
          isNull(recipeMedia.deletedAt),
          // The row could name any photo, only those of this recipe are shown.
          eq(media.recipeId, link.recipeId),
          isNull(media.deletedAt),
        ),
      );
    const webp = c.req.header('Accept')?.includes('image/webp') ?? false;
    const data = file && (await storage.get(file.fileKey, `${size}.${webp ? 'webp' : 'jpg'}`));
    if (!data) return c.notFound();
    return c.body(new Uint8Array(data), 200, {
      'Content-Type': webp ? 'image/webp' : 'image/jpeg',
      // Not for long, the link can end any time.
      'Cache-Control': 'private, max-age=600',
      'X-Robots-Tag': 'noindex',
      Vary: 'Accept',
    });
  });

  // Never the app: it would ask people without an account to sign in.
  app.get('/share/*', async (c) =>
    c.html(gonePage(languagesOf(c.req.header('Accept-Language')), await fonts), 404),
  );
}

/** "de-DE,de;q=0.9,en;q=0.8" in the order people prefer them. */
export function languagesOf(header: string | undefined): string[] {
  return (header ?? '')
    .split(',')
    .map((part) => {
      const [language = '', ...rest] = part.trim().split(';');
      const quality = /^\s*q=([\d.]+)/.exec(rest.join(';'))?.[1];
      return { language: language.trim(), quality: quality === undefined ? 1 : Number(quality) };
    })
    .filter(({ language, quality }) => /^[A-Za-z]{2,3}(-|$)/.test(language) && quality > 0)
    .sort((a, b) => b.quality - a.quality)
    .map(({ language }) => language);
}
