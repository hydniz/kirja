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

/** For example "1,85 €". */
export const formatMoney = (value: number, currency: string): string =>
  new Intl.NumberFormat(i18next.language, { style: 'currency', currency }).format(value);

/** Like money, but says so when it is less than the smallest coin. */
export const formatCost = (value: number, currency: string): string =>
  value > 0 && value < 0.01
    ? i18next.t('aiUsage.below', { cost: formatMoney(0.01, currency) })
    : formatMoney(value, currency);

const MILLION = 1_000_000;

/** For example "45.300" or "1,25 Mio.". */
export const formatTokens = (count: number): string =>
  count < MILLION
    ? new Intl.NumberFormat(i18next.language).format(count)
    : i18next.t('aiUsage.millions', {
        number: new Intl.NumberFormat(i18next.language, { maximumFractionDigits: 2 }).format(
          count / MILLION,
        ),
      });

/** For example "4,5". */
export const formatRating = (rating: number): string =>
  new Intl.NumberFormat(i18next.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rating);

const dayFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(i18next.language, { ...options, timeZone: 'UTC' });
const atNoon = (date: string) => Date.parse(`${date}T12:00:00Z`);

/** A day of the plan, YYYY-MM-DD, for example "Mo 21". */
export function formatDay(date: string): string {
  const weekday = dayFormat({ weekday: 'short' }).format(atNoon(date)).replace(/\.$/, '');
  return `${weekday} ${Number(date.slice(8))}`;
}

/** For example "Montag, 21. Dez.". */
export const formatDayLong = (date: string): string =>
  dayFormat({ weekday: 'long', day: 'numeric', month: 'short' }).format(atNoon(date));

/** For example "21. Dez.". */
export const formatDateOnly = (date: string): string =>
  dayFormat({ day: 'numeric', month: 'short' }).format(atNoon(date));

/** For example "Dezember 2026". */
export const formatMonth = (date: string): string =>
  dayFormat({ month: 'long', year: 'numeric' }).format(atNoon(date));

/** For example "Mo", from any date of that weekday. */
export const formatWeekday = (date: string): string =>
  dayFormat({ weekday: 'short' }).format(atNoon(date)).replace(/\.$/, '');

const GIGABYTE = 1024 ** 3;

/** For example "1,2 GB" or "340 MB". */
export function formatBytes(bytes: number): string {
  const isLarge = bytes >= GIGABYTE;
  return new Intl.NumberFormat(i18next.language, {
    style: 'unit',
    unit: isLarge ? 'gigabyte' : 'megabyte',
    maximumFractionDigits: isLarge ? 1 : 0,
  }).format(isLarge ? bytes / GIGABYTE : Math.max(1, bytes / 1024 ** 2));
}
