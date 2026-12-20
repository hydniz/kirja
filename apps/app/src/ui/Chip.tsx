import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { Text } from './Text';

export interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

/** A choice that can be switched on and off on its own. */
export function Chip({ label, selected, onPress }: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={selected}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: selected ? colors.ink : colors.line },
        selected && { backgroundColor: colors.ink },
      ]}
    >
      <Text variant="small" color={selected ? 'bg' : 'ink'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: radius.control,
  },
});
