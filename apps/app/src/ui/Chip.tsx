import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { Reach } from './Reach';
import { Text } from './Text';

export interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** One of several where exactly one is chosen. */
  single?: boolean;
  /** Proposed by Kirja and not chosen yet. */
  suggested?: boolean;
}

/** A choice that can be switched on and off on its own. */
export function Chip({ label, selected, onPress, single, suggested }: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      role={single ? 'radio' : 'checkbox'}
      aria-checked={selected}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: colors.rowLine, backgroundColor: selected ? colors.ink : colors.chip },
        suggested && {
          borderStyle: 'dashed',
          borderColor: colors.lineStrong,
          backgroundColor: 'transparent',
        },
      ]}
    >
      <Reach y={4} />
      <Text variant="small" color={selected ? 'bg' : 'ink'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingVertical: 4,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: radius.control,
  },
});
