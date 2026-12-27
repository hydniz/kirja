import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, touch } from '@/theme/tokens';
import { Text } from './Text';

export interface TabsProps<T extends string> {
  /** Names the group for screen readers. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}

/** One row of equal choices with exactly one selected, as used for ratings and settings. */
export function Tabs<T extends string>({ label, options, value, onChange }: TabsProps<T>) {
  const { colors, scale } = useTheme();
  return (
    <View role="radiogroup" aria-label={label} style={[styles.row, { borderColor: colors.line }]}>
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            role="radio"
            aria-checked={selected}
            onPress={() => onChange(option.value)}
            style={[
              styles.option,
              index > 0 && { borderLeftWidth: 1, borderLeftColor: colors.line },
              selected && { backgroundColor: colors.ink },
            ]}
          >
            <Text
              variant="small"
              color={selected ? 'bg' : 'ink'}
              numberOfLines={scale > 1 ? 2 : 1}
              style={styles.text}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    minHeight: touch,
    borderWidth: 1,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  text: { textAlign: 'center' },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
});
