import { api, type Entities, type Row } from '@kirja/contracts';
import { addDays, bySlot, dayOf, formatNumber } from '@kirja/core';
import { and, eq, gte, isNull, lte } from 'drizzle-orm';
import type { Hono } from 'hono';
import { calendarFile } from '../calendar/ics';
import type { Db } from '../db/database';
import { calendarLinks, households, mealPlanEntries, users } from '../db/schema';
import { ApiError } from '../errors';
import { OK } from '../http';
import { randomToken } from '../ids';
import { isMember, loadAccess } from '../policy';
import type { RouteDeps } from './deps';

type Link = typeof calendarLinks.$inferSelect;
type Entry = Row<Entities['mealPlanEntries']>;

const DAYS_BACK = 31;
const DAYS_AHEAD = 366;

const words = {
  de: {
    plan: 'Essensplan',
    servings: (count: string) => (count === '1' ? '1 Portion' : `${count} Portionen`),
    slots: {
      ...{ breakfast: 'Frühstück', lunch: 'Mittag', snack: 'Zwischendurch', dinner: 'Abend' },
      custom: null,
    },
  },
  en: {
    plan: 'Meal plan',
    servings: (count: string) => (count === '1' ? '1 serving' : `${count} servings`),
    slots: {
      ...{ breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' },
      custom: null,
    },
  },
} as const;

const mine = (userId: string, householdId: string) =>
  and(eq(calendarLinks.userId, userId), eq(calendarLinks.householdId, householdId));

/** The plan of a household for the calendar on a phone, behind an address only its owner knows. */
export function calendarRoutes(app: Hono, { handle, db, config }: RouteDeps) {
  async function requireMember(userId: string, householdId: string) {
    if (!isMember(await loadAccess(db, userId), householdId)) {
      throw new ApiError('not_found', 'No such household');
    }
  }
  const find = async (userId: string, householdId: string) => {
    const [link] = await db.select().from(calendarLinks).where(mine(userId, householdId));
    return link ? { token: link.token } : null;
  };

  handle(api.calendarLink, async ({ params, userId }) => {
    await requireMember(userId, params.id);
    return { link: await find(userId, params.id) };
  });

  handle(api.createCalendarLink, async ({ params, body, userId }) => {
    await requireMember(userId, params.id);
    await db
      .insert(calendarLinks)
      .values({
        token: randomToken(),
        userId,
        householdId: params.id,
        language: body.language,
        createdAt: Date.now(),
      })
      .onConflictDoNothing();
    return (await find(userId, params.id))!;
  });

  handle(api.removeCalendarLink, async ({ params, userId }) => {
    await db.delete(calendarLinks).where(mine(userId, params.id));
    return OK;
  });

  app.get('/calendar/:file', async (c) => {
    c.header('Cache-Control', 'private, no-store');
    c.header('X-Robots-Tag', 'noindex');
    const token = /^([\w-]{40,50})\.ics$/.exec(c.req.param('file'))?.[1];
    const link = token && (await aliveLink(db, token));
    if (!link) return c.text('This calendar does not exist any more.', 404);
    const file = await fileOf(db, link, config.PUBLIC_URL.replace(/\/$/, ''));
    c.header('Content-Type', 'text/calendar; charset=utf-8');
    c.header('Content-Disposition', 'inline; filename="kirja.ics"');
    return c.body(file);
  });
  // Never the app: a calendar would read its page as a broken file.
  app.get('/calendar/*', (c) => c.text('This calendar does not exist any more.', 404));
}

/** A link ends with the access of the person who made it. */
async function aliveLink(db: Db, token: string): Promise<Link | null> {
  const [link] = await db.select().from(calendarLinks).where(eq(calendarLinks.token, token));
  if (!link) return null;
  const [owner] = await db
    .select({ disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, link.userId));
  if (!owner || owner.disabledAt !== null) return null;
  return isMember(await loadAccess(db, link.userId), link.householdId) ? link : null;
}

/** Only what every member sees in the plan: day, meal, title, servings and the note. */
async function fileOf(db: Db, { householdId, language }: Link, address: string): Promise<string> {
  const today = dayOf(Date.now());
  const [household] = await db
    .select({ name: households.name })
    .from(households)
    .where(eq(households.id, householdId));
  const entries = (await db
    .select()
    .from(mealPlanEntries)
    .where(
      and(
        eq(mealPlanEntries.householdId, householdId),
        gte(mealPlanEntries.date, addDays(today, -DAYS_BACK)),
        lte(mealPlanEntries.date, addDays(today, DAYS_AHEAD)),
        isNull(mealPlanEntries.deletedAt),
      ),
    )) as unknown as Entry[];
  const text = language === 'de' ? words.de : words.en;
  return calendarFile(
    `${text.plan} ${String(household?.name ?? '')}`.trim(),
    entries
      .sort((a, b) => a.date.localeCompare(b.date) || bySlot(a, b))
      .map((entry) => {
        const slot = text.slots[entry.slot];
        const servings = formatNumber(Math.round(entry.servings * 10) / 10, language, false);
        return {
          id: entry.id,
          date: entry.date,
          title: slot ? `${slot}: ${entry.recipeTitle}` : entry.recipeTitle,
          description: [text.servings(servings), entry.note].filter(Boolean).join('\n'),
          url: `${address}/recipe/${entry.recipeId}`,
          updatedAt: entry.updatedAt,
        };
      }),
  );
}
