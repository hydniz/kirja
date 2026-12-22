import { daysFrom } from '@kirja/core';
import { StyleSheet, View } from 'react-native';
import { formatDay } from '@/lib/format';
import { space } from '@/theme/tokens';
import { Chip } from '@/ui';

interface DayChipsProps {
  label: string;
  from: string;
  count: number;
  value: string | null;
  onChange: (date: string) => void;
}

/** One of the next days. */
export function DayChips({ label, from, count, value, onChange }: DayChipsProps) {
  return (
    <View role="radiogroup" aria-label={label} style={styles.row}>
      {daysFrom(from, count).map((date) => (
        <Chip
          key={date}
          single
          label={formatDay(date)}
          selected={date === value}
          onPress={() => onChange(date)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
