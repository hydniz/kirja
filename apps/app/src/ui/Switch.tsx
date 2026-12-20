import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space, touch } from '@/theme/tokens';
import { Text } from './Text';

export interface SwitchProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Puts the switch right behind its label, for use next to other things. */
  inline?: boolean;
}

export function Switch({ label, value, onChange, inline }: SwitchProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      role="switch"
      aria-checked={value}
      onPress={() => onChange(!value)}
      style={[styles.row, inline && styles.inline]}
    >
      <Text variant={inline ? 'small' : 'body'} style={inline ? undefined : styles.label}>
        {label}
      </Text>
      <View style={[styles.track, { backgroundColor: value ? colors.ink : colors.lineStrong }]}>
        <View style={[styles.knob, { backgroundColor: colors.surface }, value && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch },
  inline: { gap: 10 },
  label: { flex: 1 },
  track: { width: 40, height: 24, borderRadius: 12, padding: 2 },
  knob: { width: 20, height: 20, borderRadius: 10 },
  knobOn: { marginLeft: 16 },
});
