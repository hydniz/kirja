import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { Icon } from './Icon';
import { Reach } from './Reach';
import { Text } from './Text';

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  /** The value as shown, for example "12 Stück". */
  text: string;
  decreaseLabel: string;
  increaseLabel: string;
  min?: number;
  max?: number;
  step?: number;
}

export function Stepper({
  value,
  onChange,
  text,
  decreaseLabel,
  increaseLabel,
  min = 1,
  max = 99,
  step = 1,
}: StepperProps) {
  const { colors, scale } = useTheme();
  const size = { width: Math.round(40 * scale), height: Math.round(34 * scale) };
  const change = (delta: number) => onChange(Math.min(max, Math.max(min, value + delta)));
  return (
    <View style={[styles.row, { borderColor: colors.line }]}>
      <Pressable
        role="button"
        aria-label={decreaseLabel}
        disabled={value <= min}
        hitSlop={4}
        onPress={() => change(-step)}
        style={[styles.button, size, value <= min && styles.disabled]}
      >
        <Reach x={2} y={5} />
        <Icon name="minus" size={16} />
      </Pressable>
      <Text variant="small" aria-live="polite">
        {text}
      </Text>
      <Pressable
        role="button"
        aria-label={increaseLabel}
        disabled={value >= max}
        hitSlop={4}
        onPress={() => change(step)}
        style={[styles.button, size, value >= max && styles.disabled]}
      >
        <Reach x={2} y={5} />
        <Icon name="plus" size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  button: { alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
});
