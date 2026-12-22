import type { Unit } from '@kirja/contracts';
import { unitName } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Chip } from '@/ui';

/** Units that things in the store and at home are counted in. */
const units: readonly Unit[] = [
  'piece',
  'g',
  'kg',
  'ml',
  'l',
  'pack',
  'can',
  'jar',
  'bottle',
  'bunch',
];

interface UnitChipsProps {
  value: Unit | null;
  onChange: (unit: Unit) => void;
}

export function UnitChips({ value, onChange }: UnitChipsProps) {
  const { t, i18n } = useTranslation();
  const offered = value === null || units.includes(value) ? units : [value, ...units];
  return (
    <View role="radiogroup" aria-label={t('pantry.unit')} style={styles.chips}>
      {offered.map((unit) => (
        <Chip
          key={unit}
          single
          label={unitName(unit, 1, i18n.language)}
          selected={unit === value}
          onPress={() => onChange(unit)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
