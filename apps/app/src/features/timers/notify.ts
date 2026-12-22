import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** A notification for a moment that is still ahead. */
export interface Alarm {
  id: string;
  title: string;
  body: string;
  at: number;
}

export async function askForNotifications() {
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) await Notifications.requestPermissionsAsync();
}

let queue: Promise<void> = Promise.resolve();

/**
 * Each device schedules its own notifications. `alarms` are all of this kind, others of it are
 * taken back, also those from before a restart.
 */
export function syncAlarms(kind: string, alarms: readonly Alarm[]): void {
  queue = queue.then(() => apply(kind, alarms)).catch(() => undefined);
}

async function apply(kind: string, alarms: readonly Alarm[]) {
  const now = Date.now();
  // The time is part of the name, so a moved alarm counts as a new one.
  const missing = new Map(
    alarms
      .filter((alarm) => alarm.at > now)
      .map((alarm) => [`${kind}:${alarm.id}:${alarm.at}`, alarm]),
  );
  for (const { identifier } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!identifier.startsWith(`${kind}:`) || missing.delete(identifier)) continue;
    await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  for (const [identifier, { title, body, at }] of missing) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title, body, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}

/** The page title only exists on the web. */
export function showInTitle(_text: string | null) {}
