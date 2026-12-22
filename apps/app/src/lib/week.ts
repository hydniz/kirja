import { dayOf } from '@kirja/core';
import { getCalendars } from 'expo-localization';
import { useNow } from './use-now';

/** 0 for Sunday to 6 for Saturday, as set on the device. Monday when it does not say. */
export function firstWeekday(): number {
  const day = getCalendars()[0]?.firstWeekday;
  return day ? day - 1 : 1;
}

/** Today as YYYY-MM-DD. Changes at midnight while the screen is open. */
export const useToday = (): string => dayOf(useNow(60_000));
