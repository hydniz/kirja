import type { Timer } from '@kirja/core';
import { timerNotifications } from '../../../native/timer-notifications';
import i18n from '@/i18n';
import { extensions } from './store';

/** One quiet notification per running timer, the system counts it down by itself. */
export function showOngoing(timers: readonly Timer[]) {
  void timerNotifications
    ?.show(
      i18n.t('timers.running'),
      timers.flatMap(({ id, label, endsAt }) =>
        endsAt === null
          ? []
          : [
              {
                id,
                title: label,
                endsAt,
                url: 'kirja://',
                actions: extensions.map((minutes) => ({
                  label: i18n.t('timers.plus', { minutes }),
                  // Opens the app, which owns the timer and syncs it.
                  url: `kirja://timer?id=${id}&plus=${minutes}`,
                })),
              },
            ],
      ),
    )
    .catch(() => undefined);
}

/** The buttons are links, so there is nothing to listen to. */
export function listenToOngoing(_run: (timerId: string, minutes: number) => void): () => void {
  return () => undefined;
}
