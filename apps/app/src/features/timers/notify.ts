import type { Timer } from '@kirja/core';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const scheduled = new Map<string, { id: string; endsAt: number }>();

export async function askForNotifications() {
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) await Notifications.requestPermissionsAsync();
}

/** Each device schedules its own notification for every running timer it knows. */
export async function syncNotifications(timers: readonly Timer[], body: (timer: Timer) => string) {
  const running = new Map(
    timers.flatMap((timer) =>
      timer.state === 'running' && timer.endsAt !== null && timer.endsAt > Date.now()
        ? [[timer.id, timer] as const]
        : [],
    ),
  );
  for (const [timerId, entry] of scheduled) {
    if (running.get(timerId)?.endsAt === entry.endsAt) continue;
    scheduled.delete(timerId);
    await Notifications.cancelScheduledNotificationAsync(entry.id);
  }
  for (const [timerId, timer] of running) {
    if (scheduled.has(timerId)) continue;
    const id = await Notifications.scheduleNotificationAsync({
      content: { title: timer.label, body: body(timer), sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: timer.endsAt! },
    });
    scheduled.set(timerId, { id, endsAt: timer.endsAt! });
  }
}

/** The page title only exists on the web. */
export function showInTitle(_text: string | null) {}

/** Native notifications are scheduled ahead, nothing to do when a timer ends. */
export function notifyNow(_timer: Timer, _body: string) {}
