import type { Alarm } from './notify';

const baseTitle = typeof document === 'undefined' ? 'Kirja' : document.title;
/** Browsers cannot wait longer in one go. */
const MAX_WAIT = 2 ** 31 - 1;

/** Whether notifications can be shown, or `open` as long as nobody was asked. */
export async function notificationState(): Promise<'granted' | 'denied' | 'open'> {
  if (typeof Notification === 'undefined') return 'denied';
  return Notification.permission === 'default' ? 'open' : Notification.permission;
}

/** Returns whether notifications can be shown. */
export async function askForNotifications(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'default') await Notification.requestPermission();
  return Notification.permission === 'granted';
}

const waiting = new Map<string, { at: number; timer: ReturnType<typeof setTimeout> }>();

/** The browser cannot schedule ahead, so the open tab waits and notifies. */
export function syncAlarms(kind: string, alarms: readonly Alarm[]): void {
  const now = Date.now();
  const wanted = new Map(alarms.map((alarm) => [`${kind}:${alarm.id}`, alarm]));
  for (const [key, { at, timer }] of waiting) {
    if (!key.startsWith(`${kind}:`) || wanted.get(key)?.at === at) continue;
    // What is due right now still rings, its timer is just about to end.
    if (at <= now) continue;
    clearTimeout(timer);
    waiting.delete(key);
  }
  for (const [key, { title, body, at }] of wanted) {
    if (waiting.has(key) || at <= now || at - now > MAX_WAIT) continue;
    const timer = setTimeout(() => {
      waiting.delete(key);
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      new Notification(title, { body, tag: key });
    }, at - now);
    waiting.set(key, { at, timer });
  }
}

/** The countdown of the next timer in the tab title. */
export function showInTitle(text: string | null) {
  if (typeof document === 'undefined') return;
  document.title = text ? `${text} ${baseTitle}` : baseTitle;
}

/** Notifications of a page have no buttons. */
export function listenToAlarms(_run: (timerId: string, minutes: number) => void): () => void {
  return () => undefined;
}
