import { addDays } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { Chip, DateField, Text } from '@/ui';

const periods = [
  { key: 'days', count: 3, days: 3 },
  { key: 'weeks', count: 1, days: 7 },
  { key: 'weeks', count: 2, days: 14 },
  { key: 'months', count: 1, days: 30 },
] as const;

interface ExpiryFieldProps {
  value: string | null;
  /** Kirja expects this date, nobody has read or chosen it. */
  isGuess: boolean;
  onChange: (date: string | null) => void;
}

/** How long something keeps, from a calendar or as a common period. */
export function ExpiryField({ value, isGuess, onChange }: ExpiryFieldProps) {
  const { t } = useTranslation();
  const today = useToday();
  return (
    <View style={styles.field}>
      <DateField
        label={t('pantry.expires')}
        value={value}
        emptyText={t('pantry.pickDate')}
        onChange={onChange}
      />
      {isGuess && value ? (
        <Text variant="small" color="inkMuted">
          {t('pantry.guessed')}
        </Text>
      ) : null}
      <View style={styles.chips}>
        {periods.map(({ key, count, days }) => {
          const date = addDays(today, days);
          const selected = value === date && !isGuess;
          return (
            <Chip
              key={days}
              label={t(`pantry.${key}`, { count })}
              selected={selected}
              onPress={() => onChange(selected ? null : date)}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
