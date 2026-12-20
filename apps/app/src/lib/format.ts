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
