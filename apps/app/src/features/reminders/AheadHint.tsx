import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { Button, Notice } from '@/ui';
import { useAhead, useAheadDone } from './ahead';
import { useReminderTime } from './reminder-times';
import { useNotifications } from './use-notifications';
import { aheadText } from './ahead-alarms';

/** What has to be done today for the dishes of tomorrow. */
export function AheadHint() {
  const { t } = useTranslation();
  const today = useToday();
  const ahead = useAhead(today, 1);
  const { isDone, finish } = useAheadDone();
  // The reminder is on from the start, the device has to allow it once.
  const { state, ask } = useNotifications();
  const canAsk = useReminderTime('ahead') !== null && state === 'open';
  return (ahead ?? [])
    .filter((one) => !isDone(one))
    .map((one) => (
      <Notice
        key={one.id}
        text={t('reminders.aheadFor', {
          title: one.title,
          text: aheadText(one, { thaw: (names) => t('reminders.thaw', { names }) }),
        })}
      >
        <View style={styles.actions}>
          <Button label={t('reminders.aheadDone')} onPress={() => finish([one], today)} />
          <Button
            kind="quiet"
            label={t('reminders.toRecipe')}
            onPress={() => router.push(`/recipe/${one.recipeId}`)}
          />
          {canAsk ? (
            <Button kind="quiet" label={t('reminders.allow')} onPress={() => void ask()} />
          ) : null}
        </View>
      </Notice>
    ));
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
