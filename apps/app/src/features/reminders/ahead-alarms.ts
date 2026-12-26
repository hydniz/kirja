import { addDays } from '@kirja/core';
import type { Reminder } from './expiry-alarms';

/** What has to be done the evening before for one planned dish. */
export interface Ahead {
  id: string;
  recipeId: string;
  title: string;
  /** Day of the meal. */
  date: string;
  /** The step to begin with. */
  step: string | null;
  /** Names of what lies in the freezer. */
  thaw: string[];
}

export interface AheadWords {
  title: string;
  thaw: (names: string) => string;
}

/** What to do for a dish, as one short text. */
export const aheadText = ({ step, thaw }: Ahead, words: Pick<AheadWords, 'thaw'>): string =>
  [thaw.length > 0 ? words.thaw(thaw.join(', ')) : '', step ?? ''].filter(Boolean).join(' ');

/** One notification for every evening before a day that needs one. */
export function aheadAlarms(list: readonly Ahead[], time: string, words: AheadWords): Reminder[] {
  const [hours = 18, minutes = 0] = time.split(':').map(Number);
  return [...new Set(list.map(({ date }) => date))].map((date) => {
    const dishes = list.filter((ahead) => ahead.date === date);
    const at = new Date(`${addDays(date, -1)}T00:00:00`);
    // By the clock, also on the days it is changed.
    at.setHours(hours, minutes);
    const lines = dishes.map((ahead) => `${ahead.title}: ${aheadText(ahead, words)}`);
    return {
      // Another text needs another name, or the old one would stay.
      id: [
        date,
        ...dishes.map(({ id, step, thaw }) => `${id}.${step ? 1 : 0}.${thaw.length}`),
      ].join('/'),
      title: words.title,
      body: lines.join('\n'),
      at: at.getTime(),
      isRelaxed: true as const,
    };
  });
}
