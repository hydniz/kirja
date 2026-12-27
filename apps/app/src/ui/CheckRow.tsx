import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { CheckBox } from './CheckBox';
import { Text } from './Text';

/** One of several things that can be left out of what happens next. */
export function CheckRow({
  label,
  detail,
  isChecked,
  onPress,
}: {
  label: string;
  detail?: string;
  isChecked: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={isChecked}
      aria-label={detail ? `${label}: ${detail}` : label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.rowLine },
        pressed && styles.pressed,
      ]}
    >
      <CheckBox isChecked={isChecked} />
      <View style={styles.text}>
        <Text color={isChecked ? 'ink' : 'inkMuted'}>{label}</Text>
        {detail ? (
          <Text variant="small" color="inkMuted">
            {detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
  },
  text: { flex: 1 },
  pressed: { opacity: 0.6 },
});
