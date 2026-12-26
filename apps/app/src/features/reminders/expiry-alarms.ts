import { daysFrom, daysUntil } from '@kirja/core';

/** Early enough to still cook with it, and once more on the last day. */
const DAYS_BEFORE = [2, 0] as const;
/** iOS keeps at most 64 notifications, timers need some of them too. */
const DAYS_AHEAD = 14;

export interface Expiring {
  id: string;
  text: string;
  expiresOn: string | null;
}

export interface ExpiryWords {
  title: string;
  soon: (names: string) => string;
  today: (names: string) => string;
}

export interface Reminder {
  id: string;
  title: string;
  body: string;
  at: number;
  isRelaxed: true;
}

/** One notification for every morning on which something needs to be used up. */
export function expiryAlarms(
  items: readonly Expiring[],
  today: string,
  time: string,
  words: ExpiryWords,
): Reminder[] {
  const [hours = 8, minutes = 0] = time.split(':').map(Number);
  return daysFrom(today, DAYS_AHEAD).flatMap((day) => {
    const dueIn = (days: number) =>
      items.filter((item) => item.expiresOn && daysUntil(item.expiresOn, day) === days);
    const [soon, last] = DAYS_BEFORE.map(dueIn) as [Expiring[], Expiring[]];
    if (soon.length + last.length === 0) return [];
    const names = (list: readonly Expiring[]) =>
      [...new Set(list.map((item) => item.text))].sort((a, b) => a.localeCompare(b)).join(', ');
    const at = new Date(`${day}T00:00:00`);
    // By the clock, also on the days it is changed.
    at.setHours(hours, minutes);
    return [
      {
        // What it is about belongs to the name, so that using something up changes the text.
        id: [day, ...[...last, ...soon].map(({ id }) => id)].join('/'),
        title: words.title,
        body: [
          last.length > 0 ? words.today(names(last)) : '',
          soon.length > 0 ? words.soon(names(soon)) : '',
        ]
          .filter(Boolean)
          .join(' '),
        at: at.getTime(),
        isRelaxed: true as const,
      },
    ];
  });
}
