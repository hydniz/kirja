import { requireOptionalNativeModule } from 'expo';

export interface OngoingTimer {
  id: string;
  title: string;
  endsAt: number;
  /** Opened by a tap on the notification. */
  url: string;
  actions: { label: string; url: string }[];
}

interface TimerNotifications {
  /** Shows exactly these timers and takes back all others. */
  show(channelName: string, timers: OngoingTimer[]): Promise<void>;
}

/** Counting notifications on Android. Null where there is no such module. */
export const timerNotifications =
  requireOptionalNativeModule<TimerNotifications>('KirjaTimerNotifications');
