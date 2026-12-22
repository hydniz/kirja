import type { MealPlanEntry } from '@kirja/contracts';

/** Days are handled as YYYY-MM-DD, free of time zones. */
export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** The day on the clock of the person, not in UTC. */
export function dayOf(millis: number): string {
  const date = new Date(millis);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** 0 for Sunday to 6 for Saturday. */
export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

export function startOfWeek(date: string, firstWeekday: number): string {
  return addDays(date, -((weekdayOf(date) - firstWeekday + 7) % 7));
}

export const daysFrom = (start: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => addDays(start, i));

/** Every day of the month of `date`, with the days around it that fill the first and last week. */
export function monthGrid(date: string, firstWeekday: number): string[] {
  const first = `${date.slice(0, 7)}-01`;
  const start = startOfWeek(first, firstWeekday);
  const next = addDays(`${date.slice(0, 7)}-28`, 4).slice(0, 7);
  const last = addDays(`${next}-01`, -1);
  const days: string[] = [];
  for (let day = start; day <= last || days.length % 7 !== 0; day = addDays(day, 1)) days.push(day);
  return days;
}

export const mealSlots = ['breakfast', 'lunch', 'snack', 'dinner', 'custom'] as const;
export type MealSlot = (typeof mealSlots)[number];

export const bySlot = (
  a: Pick<MealPlanEntry, 'slot' | 'createdAt'>,
  b: Pick<MealPlanEntry, 'slot' | 'createdAt'>,
) => mealSlots.indexOf(a.slot) - mealSlots.indexOf(b.slot) || a.createdAt - b.createdAt;

const mainMeals: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner'];

/** What is planned already for the same meal. In between, several things are normal. */
export function takenBy<E extends Pick<MealPlanEntry, 'id' | 'date' | 'slot'>>(
  entries: readonly E[],
  dates: readonly string[],
  slot: MealSlot,
  except?: string,
): E[] {
  if (!mainMeals.includes(slot)) return [];
  return entries.filter(
    (entry) => entry.slot === slot && entry.id !== except && dates.includes(entry.date),
  );
}

/** Whether a planned dish is still ahead: not in the past and not cooked today. */
export function isUpcoming(
  entry: Pick<MealPlanEntry, 'date' | 'recipeId'>,
  today: string,
  cookedToday: ReadonlySet<string>,
): boolean {
  if (entry.date !== today) return entry.date > today;
  return !cookedToday.has(entry.recipeId);
}
