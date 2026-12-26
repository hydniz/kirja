import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { askForNotifications } from '@/features/timers/notify';
import { isWeb } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Notice, Section, Switch, Text, TimeField } from '@/ui';
import { setExpiryTime, useExpiryTime, USUAL_TIME } from './expiry';

/** What Kirja speaks up about on its own. Everything is off until someone wants it. */
export function Reminders() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  const time = useExpiryTime();
  const [isBlocked, setBlocked] = useState(false);
  return (
    <Section title={t('reminders.title')}>
      <View style={styles.content}>
        <Switch
          label={t('reminders.expiry')}
          value={time !== null}
          onChange={(on) => {
            setExpiryTime(on ? USUAL_TIME : null);
            setBlocked(false);
            if (on) void askForNotifications().then((granted) => setBlocked(!granted));
          }}
        />
        <Text variant="small" color="inkMuted">
          {t(isWeb ? 'reminders.expiryWeb' : 'reminders.expiryHint')}
        </Text>
        {isBlocked ? <Notice text={t('reminders.blocked')} /> : null}
        {time === null ? null : (
          <TimeField
            label={t('reminders.time')}
            value={time}
            onChange={setExpiryTime}
            earlierLabel={t('reminders.earlier')}
            laterLabel={t('reminders.later')}
          />
        )}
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

const styles = StyleSheet.create({ content: { gap: space.md, maxWidth: 420 } });
