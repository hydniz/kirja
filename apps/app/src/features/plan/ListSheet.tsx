import { addDays } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { addPlanToList } from '@/features/shopping/store';
import { formatDay } from '@/lib/format';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Sheet, Text } from '@/ui';
import { useMeals, useShopper } from './use-plan';

const DAYS = 14;

interface ListSheetProps {
  open: boolean;
  onClose: () => void;
  /** First day that is offered. */
  from: string;
  /** With the titles of dishes whose ingredients are not known on this device. */
  onDone: (unknown: string[]) => void;
}

/** Chooses the days whose dishes go on the shopping list. */
export function ListSheet({ open, onClose, ...props }: ListSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('plan.toList')}>
      {open ? <Days {...props} /> : null}
    </Sheet>
  );
}

function Days({ from, onDone }: Pick<ListSheetProps, 'from' | 'onDone'>) {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const meals = useMeals(from, addDays(from, DAYS - 1));
  const [without, setWithout] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  if (!meals) return null;
  const days = [...new Set(meals.map(({ entry }) => entry.date))];
  if (days.length === 0) return <Text color="inkMuted">{t('plan.empty')}</Text>;
  const chosen = meals.filter(({ entry }) => !without.has(entry.date));
  return (
    <View style={styles.form}>
      <Field label={t('plan.days')}>
        <View style={styles.chips}>
          {days.map((date) => (
            <Chip
              key={date}
              label={formatDay(date)}
              selected={!without.has(date)}
              onPress={() => {
                const next = new Set(without);
                if (!next.delete(date)) next.add(date);
                setWithout(next);
              }}
            />
          ))}
        </View>
      </Field>
      <Text color="inkMuted">{chosen.map(({ entry }) => entry.recipeTitle).join(', ')}</Text>
      <Button
        size="large"
        kind="primary"
        label={t('plan.putOnList')}
        disabled={busy || !shopper || chosen.length === 0}
        onPress={async () => {
          if (!shopper) return;
          setBusy(true);
          onDone(
            await addPlanToList(
              db,
              shopper,
              chosen.map(({ entry }) => entry.id),
            ),
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
