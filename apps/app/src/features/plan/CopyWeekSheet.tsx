import { addDays } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLive } from '@/data/use-live';
import { useApp } from '@/features/session/AppProvider';
import { formatDateOnly } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Sheet, Text } from '@/ui';
import { withTitles } from './dishes';
import { copyWeek, loadPlan } from './store';
import { useShopper } from './use-plan';

const WEEKS = 12;

interface CopyWeekSheetProps {
  open: boolean;
  onClose: () => void;
  /** First day of the week the dishes go to. */
  week: string;
  onCopied: (ids: string[]) => void;
}

/** Fills a week with the dishes of an earlier one. */
export function CopyWeekSheet({ open, onClose, week, onCopied }: CopyWeekSheetProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const shopper = useShopper();
  const entries = useLive(['past', shopper?.householdId, shopper?.language, week], async (orm) =>
    shopper
      ? withTitles(
          orm,
          await loadPlan(orm, shopper.householdId, addDays(week, -7 * WEEKS), addDays(week, -1)),
          shopper.language,
        )
      : [],
  );
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(week, -7 * (i + 1)))
    .map((from) => ({
      from,
      titles: (entries ?? [])
        .filter(({ date }) => date >= from && date <= addDays(from, 6))
        .map((entry) => entry.recipeTitle),
    }))
    .filter(({ titles }) => titles.length > 0);
  return (
    <Sheet open={open} onClose={onClose} title={t('plan.copyWeek')}>
      {entries && weeks.length === 0 ? <Text color="inkMuted">{t('plan.noWeeks')}</Text> : null}
      {weeks.map(({ from, titles }) => (
        <Pressable
          key={from}
          role="button"
          onPress={() => {
            if (shopper) void copyWeek(db, shopper, from, week).then(onCopied);
            onClose();
          }}
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: colors.rowLine },
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.text}>
            <Text>
              {t('plan.range', {
                from: formatDateOnly(from),
                to: formatDateOnly(addDays(from, 6)),
              })}
            </Text>
            <Text variant="small" color="inkMuted" numberOfLines={2}>
              {titles.join(', ')}
            </Text>
          </View>
        </Pressable>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { borderBottomWidth: 1, paddingVertical: space.md },
  pressed: { opacity: 0.6 },
  text: { gap: 3 },
});
