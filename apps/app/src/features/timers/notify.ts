import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import i18n from '@/i18n';
import { timerSoundNames, type TimerSound } from './sounds';
import { extensions } from './store';

const TIMER = 'timer';

Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    // The open app rings and shows the timer itself.
    const shouldNotify = !request.identifier.startsWith(`${TIMER}:`);
    return {
      shouldPlaySound: shouldNotify,
      shouldSetBadge: false,
      shouldShowBanner: shouldNotify,
      shouldShowList: true,
    };
  },
});

/** A notification for a moment that is still ahead. */
export interface Alarm {
  id: string;
  title: string;
  body: string;
  at: number;
  /** Rings with this sound and offers to add minutes. Without it the device decides. */
  sound?: TimerSound;
  /** May come a few minutes late and does not count as an alarm of the device. */
  isRelaxed?: boolean;
}

/** Whether notifications can be shown, or `open` as long as nobody was asked. */
export async function notificationState(): Promise<'granted' | 'denied' | 'open'> {
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  return granted ? 'granted' : canAskAgain ? 'open' : 'denied';
}

/** Returns whether notifications can be shown. */
export async function askForNotifications(): Promise<boolean> {
  const { granted } = await Notifications.getPermissionsAsync();
  return granted || (await Notifications.requestPermissionsAsync()).granted;
}

const channelOf = (sound: TimerSound) => `alarm-${sound}`;

/** Texts follow the language of the app, so this runs again with every change of alarms. */
async function prepare() {
  await Notifications.setNotificationCategoryAsync(
    TIMER,
    extensions.map((minutes) => ({
      identifier: String(minutes),
      buttonTitle: i18n.t('timers.plus', { minutes }),
      options: { opensAppToForeground: true },
    })),
  );
  if (Platform.OS !== 'android') return;
  // On Android the sound belongs to the channel and cannot change later.
  for (const sound of timerSoundNames) {
    await Notifications.setNotificationChannelAsync(channelOf(sound), {
      name: `${i18n.t('timers.title')}: ${i18n.t(`timers.sound.${sound}`)}`,
      importance: Notifications.AndroidImportance.MAX,
      sound: `${sound}.wav`,
      audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM },
      vibrationPattern: [0, 500, 300, 500, 300, 500],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }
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
      .map((alarm) => [`${kind}:${alarm.id}:${alarm.at}:${alarm.sound ?? ''}`, alarm]),
  );
  for (const { identifier } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!identifier.startsWith(`${kind}:`) || missing.delete(identifier)) continue;
    await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  if (missing.size > 0) await prepare();
  for (const [identifier, { title, body, at, sound, isRelaxed }] of missing) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title,
        body,
        sound: sound ? `${sound}.wav` : true,
        categoryIdentifier: sound ? TIMER : undefined,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        // Battery savers may delay everything else by minutes.
        delivery: isRelaxed ? 'bestEffort' : 'alarmClock',
        channelId: sound ? channelOf(sound) : undefined,
      },
    });
  }
}

/** Calls back when someone adds minutes on a notification, also when that opened the app. */
export function listenToAlarms(run: (timerId: string, minutes: number) => void): () => void {
  const handle = (response: Notifications.NotificationResponse) => {
    const { identifier } = response.notification.request;
    const minutes = Number(response.actionIdentifier);
    const [kind, id] = identifier.split(':');
    if (kind !== TIMER || !id || !minutes) return;
    // Otherwise the next start of the app would add them once more.
    Notifications.clearLastNotificationResponse();
    void Notifications.dismissNotificationAsync(identifier);
    run(id, minutes);
  };
  const opening = Notifications.getLastNotificationResponse();
  if (opening) handle(opening);
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  return () => subscription.remove();
}

/** The page title only exists on the web. */
export function showInTitle(_text: string | null) {}
