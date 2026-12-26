import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePantry } from '@/features/pantry/use-pantry';
import { syncAlarms, type Alarm } from '@/features/timers/notify';
import { useToday } from '@/lib/week';
import { useReminderTime } from './reminder-times';
import { expiryAlarms } from './expiry-alarms';

/** Keeps the reminders of this device in step with the pantry. */
export function ExpiryWatcher() {
  const time = useReminderTime('expiry');
  return time ? <Watching time={time} /> : <Silent />;
}

function Silent() {
  // Also takes back what was planned before the app was started.
  useEffect(() => syncAlarms('pantry', []), []);
  return null;
}

function Watching({ time }: { time: string }) {
  const { t } = useTranslation();
  const items = usePantry();
  const today = useToday();
  const alarms =
    items &&
    expiryAlarms(
      items.map(({ item }) => item),
      today,
      time,
      {
        title: t('reminders.expiryTitle'),
        today: (names) => t('reminders.expiryToday', { names }),
        soon: (names) => t('reminders.expirySoon', { names }),
      },
    );
  const known = alarms && JSON.stringify(alarms);
  useEffect(() => {
    if (known) syncAlarms('pantry', JSON.parse(known) as Alarm[]);
  }, [known]);
  return null;
}
