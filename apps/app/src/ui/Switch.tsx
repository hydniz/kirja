import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space, touch } from '@/theme/tokens';
import { useHelp } from './Help';
import { Text } from './Text';

export interface SwitchProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Puts the switch right behind its label, for use next to other things. */
  inline?: boolean;
  /** A second line, for example what belongs to it. */
  detail?: string;
  /** Explains it when someone asks for it. */
  help?: string;
}

export function Switch({ label, value, onChange, inline, detail, help }: SwitchProps) {
  const { colors } = useTheme();
  const explained = useHelp(label, help);
  const control = (
    <Pressable
      role="switch"
      aria-checked={value}
      onPress={() => onChange(!value)}
      style={[styles.row, inline && styles.inline, help !== undefined && styles.label]}
    >
      <View style={inline ? undefined : styles.label}>
        <Text variant={inline ? 'small' : 'body'}>{label}</Text>
        {detail ? (
          <Text variant="small" color="inkMuted">
            {detail}
          </Text>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: value ? colors.ink : colors.lineStrong }]}>
        <View style={[styles.knob, { backgroundColor: colors.surface }, value && styles.knobOn]} />
      </View>
    </Pressable>
  );
  if (help === undefined) return control;
  return (
    <View>
      <View style={styles.explained}>
        {control}
        {explained.button}
      </View>
      {explained.text}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch },
  explained: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  inline: { gap: 10 },
  label: { flex: 1 },
  track: { width: 40, height: 24, borderRadius: 12, padding: 2 },
  knob: { width: 20, height: 20, borderRadius: 10 },
  knobOn: { marginLeft: 16 },
});
