import i18next from '@/i18n';

/** For example "27. Dez." or "Dec 27". */
export function formatDate(millis: number): string {
  return new Intl.DateTimeFormat(i18next.language, { day: 'numeric', month: 'short' }).format(
    millis,
  );
}

/** The time today, the date otherwise. */
export function formatMoment(millis: number): string {
  if (new Date(millis).toDateString() !== new Date().toDateString()) return formatDate(millis);
  return new Intl.DateTimeFormat(i18next.language, { hour: 'numeric', minute: '2-digit' }).format(
    millis,
  );
}

const DAY = 24 * 60 * 60 * 1000;
const startOfDay = (millis: number) => new Date(millis).setHours(0, 0, 0, 0);

/** For example "gestern" or "vor 3 Wochen". */
export function formatAgo(millis: number, now = Date.now()): string {
  const days = Math.round((startOfDay(now) - startOfDay(millis)) / DAY);
  if (days <= 0) return i18next.t('time.today');
  if (days === 1) return i18next.t('time.yesterday');
  if (days < 14) return i18next.t('time.days', { count: days });
  if (days < 60) return i18next.t('time.weeks', { count: Math.floor(days / 7) });
  if (days < 730) return i18next.t('time.months', { count: Math.floor(days / 30.4) });
  return i18next.t('time.years', { count: Math.floor(days / 365) });
}

/** For example "4,5". */
export const formatRating = (rating: number): string =>
  new Intl.NumberFormat(i18next.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rating);
