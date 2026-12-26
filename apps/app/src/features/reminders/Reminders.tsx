import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { askForNotifications } from '@/features/timers/notify';
import { isWeb } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Notice, Section, Switch, Text, TimeField } from '@/ui';
import {
  setReminderTime,
  turnOnReminder,
  useReminderTime,
  type ReminderKind,
} from './reminder-times';

/** What Kirja speaks up about on its own. Everything is off until someone wants it. */
export function Reminders() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  return (
    <Section title={t('reminders.title')}>
      <View style={styles.content}>
        <Reminder
          kind="expiry"
          label={t('reminders.expiry')}
          hint={t(isWeb ? 'reminders.expiryWeb' : 'reminders.expiryHint')}
        />
        <Reminder
          kind="ahead"
          label={t('reminders.ahead')}
          hint={t(isWeb ? 'reminders.aheadWeb' : 'reminders.aheadHint')}
        />
        <Switch
          label={t('reminders.nutrients')}
          value={settings?.nutrientHints ?? false}
          onChange={(nutrientHints) => void change({ nutrientHints })}
        />
        <Text variant="small" color="inkMuted">
          {t('reminders.nutrientsHint')}
        </Text>
      </View>
    </Section>
  );
}

function Reminder({ kind, label, hint }: { kind: ReminderKind; label: string; hint: string }) {
  const { t } = useTranslation();
  const time = useReminderTime(kind);
  const [isBlocked, setBlocked] = useState(false);
  return (
    <>
      <Switch
        label={label}
        value={time !== null}
        onChange={(on) => {
          setBlocked(false);
          if (!on) return setReminderTime(kind, null);
          turnOnReminder(kind);
          void askForNotifications().then((granted) => setBlocked(!granted));
        }}
      />
      <Text variant="small" color="inkMuted">
        {hint}
      </Text>
      {isBlocked ? <Notice text={t('reminders.blocked')} /> : null}
      {time === null ? null : (
        <TimeField
          label={t('reminders.time')}
          value={time}
          onChange={(chosen) => setReminderTime(kind, chosen)}
          earlierLabel={t('reminders.earlier')}
          laterLabel={t('reminders.later')}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({ content: { gap: space.md, maxWidth: 420 } });
