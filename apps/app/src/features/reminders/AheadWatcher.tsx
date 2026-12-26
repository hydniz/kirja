import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { syncAlarms, type Alarm } from '@/features/timers/notify';
import { useToday } from '@/lib/week';
import { useAhead, useAheadDone } from './ahead';
import { aheadAlarms } from './ahead-alarms';
import { useReminderTime } from './reminder-times';

/** Keeps the evening reminders of this device in step with the plan. */
export function AheadWatcher() {
  const time = useReminderTime('ahead');
  return time ? <Watching time={time} /> : <Silent />;
}

function Silent() {
  // Also takes back what was planned before the app was started.
  useEffect(() => syncAlarms('ahead', []), []);
  return null;
}

function Watching({ time }: { time: string }) {
  const { t } = useTranslation();
  const ahead = useAhead(useToday());
  const { isDone } = useAheadDone();
  const alarms =
    ahead &&
    aheadAlarms(
      ahead.filter((one) => !isDone(one)),
      time,
      {
        title: t('reminders.aheadTitle'),
        thaw: (names) => t('reminders.thaw', { names }),
      },
    );
  const known = alarms && JSON.stringify(alarms);
  useEffect(() => {
    if (known) syncAlarms('ahead', JSON.parse(known) as Alarm[]);
  }, [known]);
  return null;
}
