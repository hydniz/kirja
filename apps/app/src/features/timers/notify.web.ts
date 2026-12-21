import type { Timer } from '@kirja/core';

const baseTitle = typeof document === 'undefined' ? 'Kirja' : document.title;

export async function askForNotifications() {
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    await Notification.requestPermission();
  }
}

/** The browser cannot schedule ahead, the tab shows a notification when a timer ends. */
export async function syncNotifications(
  _timers: readonly Timer[],
  _body: (timer: Timer) => string,
) {}

export function notifyNow(timer: Timer, body: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  new Notification(timer.label, { body, tag: timer.id });
}

/** The countdown of the next timer in the tab title. */
export function showInTitle(text: string | null) {
  if (typeof document === 'undefined') return;
  document.title = text ? `${text} ${baseTitle}` : baseTitle;
}
