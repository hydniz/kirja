import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useChangeSettings, useSettings, wantsNutrients } from '@/features/settings/use-settings';
import { isWeb } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Button, Notice, Switch, Text, TimeField } from '@/ui';
import {
  setReminderTime,
  turnOnReminder,
  useReminderTime,
  type ReminderKind,
} from './reminder-times';
import { useNotifications } from './use-notifications';

/** What Kirja speaks up about on its own. */
export function Reminders() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  return (
    <View style={styles.content}>
      <Reminder kind="expiry" label={t('reminders.expiry')} help={t('reminders.expiryHelp')} />
      <Reminder kind="ahead" label={t('reminders.ahead')} help={t('reminders.aheadHelp')} />
      <Switch
        label={t('reminders.nutrients')}
        help={t('reminders.nutrientsHelp')}
        value={settings ? wantsNutrients(settings) : false}
        onChange={(nutrientHints) => void change({ nutrientHints })}
      />
    </View>
  );
}

function Reminder({ kind, label, help }: { kind: ReminderKind; label: string; help: string }) {
  const { t } = useTranslation();
  const time = useReminderTime(kind);
  const { state, ask } = useNotifications();
  return (
    <View style={styles.reminder}>
      <Switch
        label={label}
        help={help}
        value={time !== null}
        onChange={(on) => {
          if (!on) return setReminderTime(kind, null);
          turnOnReminder(kind);
          void ask();
        }}
      />
      {time !== null && state === 'denied' ? <Notice text={t('reminders.blocked')} /> : null}
      {time !== null && state === 'open' ? (
        <Notice text={t('reminders.notAllowedYet')}>
          <Button label={t('reminders.allow')} onPress={() => void ask()} />
        </Notice>
      ) : null}
      {time !== null && isWeb ? (
        <Text variant="small" color="inkMuted">
          {t('reminders.webOnly')}
        </Text>
      ) : null}
      {time === null ? null : (
        <TimeField
          label={t('reminders.time')}
          value={time}
          onChange={(chosen) => setReminderTime(kind, chosen)}
          earlierLabel={t('reminders.earlier')}
          laterLabel={t('reminders.later')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, maxWidth: 480 },
  reminder: { gap: space.sm },
});
