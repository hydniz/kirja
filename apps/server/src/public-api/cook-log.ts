import type { RowOf } from '@kirja/contracts';
import type { PublicApi } from '@kirja/contracts/public-api';
import { addDays } from '@kirja/core';
import { and, desc, eq, gte, inArray, isNull, lt, or, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import type { Db } from '../db/database';
import { cookSessions, libraries, recipes, sessionMedia, tasterFeedback } from '../db/schema';
import { mayUse, type KeyAccess } from './keys';
import { languagesFor, loadRecipes } from './recipes';
import { invalid } from './router';
import { isoOf, pageOf, readableRecipes, rowsOf } from './rows';

const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** Entries can be from the same moment, so the id belongs to the position. */
const cursorOf = ({ finishedAt, id }: RowOf<'cookSessions'>) => `${finishedAt}_${id}`;
function after(cursor: string): SQL {
  const [, moment, id] = /^(\d{1,15})_([\w-]+)$/.exec(cursor) ?? [];
  if (!moment || !id) throw invalid('cursor');
  return or(
    lt(cookSessions.finishedAt, Number(moment)),
    and(eq(cookSessions.finishedAt, Number(moment)), lt(cookSessions.id, id)),
  )!;
}

export async function listCookLog(
  db: Db,
  access: KeyAccess,
  query: z.output<PublicApi['cookLog']['query']>,
) {
  const { key, households } = access;
  const chosen = [...households.roles.keys()];
  const rows = (
    await db
      .select({ session: cookSessions })
      .from(cookSessions)
      .innerJoin(recipes, eq(recipes.id, cookSessions.recipeId))
      .innerJoin(libraries, eq(libraries.id, recipes.libraryId))
      .where(
        and(
          isNull(cookSessions.deletedAt),
          readableRecipes(access),
          // A private recipe can have been cooked in a household the key is not meant for.
          key.householdIds
            ? or(isNull(cookSessions.householdId), inArray(cookSessions.householdId, chosen))
            : undefined,
          query.recipeId ? eq(cookSessions.recipeId, query.recipeId) : undefined,
          query.from ? gte(cookSessions.finishedAt, startOf(query.from)) : undefined,
          query.to ? lt(cookSessions.finishedAt, startOf(addDays(query.to, 1))) : undefined,
          query.cursor ? after(query.cursor) : undefined,
        ),
      )
      .orderBy(desc(cookSessions.finishedAt), desc(cookSessions.id))
      .limit(query.limit + 1)
  ).map(({ session }) => session as unknown as RowOf<'cookSessions'>);
  const { page, nextCursor } = pageOf(rows, query.limit, cursorOf);

  const ids = page.map(({ id }) => id);
  const loaded = await loadRecipes(
    db,
    access,
    [...new Set(page.map(({ recipeId }) => recipeId))],
    await languagesFor(db, access),
  );
  const titles = new Map(loaded.map(({ recipe, content }) => [recipe.id, content.title]));
  const photos = await rowsOf(db, 'sessionMedia', inArray(sessionMedia.sessionId, ids));
  const feedback = mayUse(key, 'tasters:read')
    ? await rowsOf(db, 'tasterFeedback', inArray(tasterFeedback.sessionId, ids))
    : null;

  return {
    data: page.map((session) => ({
      id: session.id,
      recipeId: session.recipeId,
      recipeTitle: titles.get(session.recipeId) ?? '',
      variantId: session.variantId,
      versionId: session.versionId,
      householdId: session.householdId,
      cookedByUserId: session.userId,
      cookedAt: isoOf(session.finishedAt),
      servings: session.servings,
      activeMinutes: session.activeSeconds === null ? null : Math.round(session.activeSeconds / 60),
      rating: session.ratingOverall,
      tasteRating: session.ratingTaste,
      effort: session.effort,
      result: session.result,
      cookAgain: session.cookAgain,
      notes: session.notes,
      photoIds: photos
        .filter(({ sessionId }) => sessionId === session.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(({ mediaId }) => mediaId),
      feedback:
        feedback
          ?.filter(({ sessionId }) => sessionId === session.id)
          .map(({ tasterId, verdict, note }) => ({ tasterId, verdict, note })) ?? null,
    })),
    nextCursor,
  };
}
