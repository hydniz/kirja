import type { CookSession, MealPlanEntry, RecipeVersion } from '@kirja/contracts';
import { bySlot, dayOf } from '@kirja/core';
import { and, asc, eq, gte, inArray, isNull, lt, or } from 'drizzle-orm';
import type { LocalDatabase, Orm } from '@/data/database';
import { tables } from '@/data/tables';
import { inLanguage, withTitles } from '@/features/plan/dishes';
import { loadPlan } from '@/features/plan/store';
import type { Shopper } from '@/features/shopping/store';

const { cookSessions, tasterFeedback, sessionMedia, tasters, recipes, recipeVersions } = tables;

export interface Eater {
  tasterId: string;
  name: string;
  verdict: 'loved' | 'liked' | 'neutral' | 'disliked';
}

export interface CookedMeal {
  session: CookSession;
  title: string;
  /** Language of the recipe, amounts of changes are written in it. */
  language: string;
  /** False when the recipe was deleted since. */
  hasRecipe: boolean;
  /** Photos of that day first, the picture of the recipe otherwise. */
  photoIds: string[];
  coverMediaId: string | null;
  eaters: Eater[];
}

export interface HistoryDay {
  date: string;
  cooked: CookedMeal[];
  /** Was in the plan, but nobody logged it. */
  onlyPlanned: MealPlanEntry[];
}

/** Local midnight at the start of a day. */
const startOf = (date: string) => new Date(`${date}T00:00:00`).getTime();

/** What was cooked from `from` until before `end`, newest day first. Later than today is no history. */
export async function loadHistory(
  orm: Orm,
  { userId, householdId, language }: Shopper,
  from: string,
  end: string,
  today: string,
): Promise<HistoryDay[]> {
  const sessions = (await orm
    .select()
    .from(cookSessions)
    .where(
      and(
        gte(cookSessions.finishedAt, startOf(from)),
        lt(cookSessions.finishedAt, startOf(end)),
        or(eq(cookSessions.householdId, householdId), eq(cookSessions.userId, userId)),
        isNull(cookSessions.deletedAt),
      ),
    )
    .orderBy(asc(cookSessions.finishedAt), asc(cookSessions.createdAt))) as CookSession[];
  const ids = sessions.map((session) => session.id);
  const [versions, dishes, feedback, photos, people, plan] = await Promise.all([
    orm
      .select()
      .from(recipeVersions)
      .where(
        inArray(
          recipeVersions.id,
          sessions.map((session) => session.versionId),
        ),
      ),
    orm
      .select()
      .from(recipes)
      .where(
        inArray(
          recipes.id,
          sessions.map((session) => session.recipeId),
        ),
      ),
    orm
      .select()
      .from(tasterFeedback)
      .where(and(inArray(tasterFeedback.sessionId, ids), isNull(tasterFeedback.deletedAt))),
    orm
      .select()
      .from(sessionMedia)
      .where(and(inArray(sessionMedia.sessionId, ids), isNull(sessionMedia.deletedAt)))
      .orderBy(asc(sessionMedia.sortOrder)),
    // Guests who were removed since still ate along.
    orm.select({ id: tasters.id, name: tasters.name }).from(tasters),
    loadPlan(orm, householdId, from, today).then((entries) => withTitles(orm, entries, language)),
  ]);
  const shown = await inLanguage(orm, versions as RecipeVersion[], language);

  const days = new Map<string, HistoryDay>();
  const dayAt = (date: string) => {
    const day = days.get(date) ?? { date, cooked: [], onlyPlanned: [] };
    days.set(date, day);
    return day;
  };
  for (const session of sessions) {
    const recipe = dishes.find((row) => row.id === session.recipeId);
    const version = shown.get(session.versionId);
    dayAt(dayOf(session.finishedAt)).cooked.push({
      session,
      title: version?.title ?? recipe?.titleCache ?? '',
      language: version?.language ?? language,
      hasRecipe: recipe !== undefined && recipe.deletedAt === null,
      photoIds: photos.filter((row) => row.sessionId === session.id).map((row) => row.mediaId),
      coverMediaId: recipe?.coverMediaId ?? null,
      eaters: feedback
        .filter((row) => row.sessionId === session.id)
        .flatMap(({ tasterId, verdict }) => {
          const name = people.find((person) => person.id === tasterId)?.name;
          return name ? [{ tasterId, name, verdict }] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    });
  }
  for (const entry of [...plan].sort(bySlot)) {
    if (entry.date >= end) continue;
    const wasCooked = days.get(entry.date)?.cooked.some(({ session }) => {
      const recipe = dishes.find((row) => row.id === session.recipeId);
      // Logs of collection recipes belong to the copy that was made for them.
      return [session.recipeId, recipe?.forkedFromRecipeId].includes(entry.recipeId);
    });
    if (!wasCooked) dayAt(entry.date).onlyPlanned.push(entry);
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** Only what one person ate, everything for null. */
export function eatenBy(days: readonly HistoryDay[], tasterId: string | null): HistoryDay[] {
  if (!tasterId) return [...days];
  return days
    .map((day) => ({
      ...day,
      cooked: day.cooked.filter(({ eaters }) => eaters.some((one) => one.tasterId === tasterId)),
      onlyPlanned: day.onlyPlanned.filter((entry) => entry.tasterIds.includes(tasterId)),
    }))
    .filter((day) => day.cooked.length + day.onlyPlanned.length > 0);
}

/** Deletes a cook log with its verdicts. Its photos stay with the recipe. */
export function removeCookLog(db: LocalDatabase, sessionId: string): Promise<void> {
  return db.write(async (tx) => {
    for (const [key, table] of [
      ['tasterFeedback', tasterFeedback],
      ['sessionMedia', sessionMedia],
    ] as const) {
      const rows = await tx.orm
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.sessionId, sessionId), isNull(table.deletedAt)));
      for (const { id } of rows) await tx.remove(key, id);
    }
    await tx.remove('cookSessions', sessionId);
  });
}
