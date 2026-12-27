import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ListRowProps {
  label: string;
  icon?: IconName;
  /** Small tag next to the name. */
  mark?: ReactNode;
  /** A second line, for example what is behind the row. */
  detail?: string;
  /** Short value on the right, for example a count. */
  value?: string;
  /** The value says that something needs a look. */
  attention?: boolean;
  selected?: boolean;
  /** The page it leads to is open next to it. */
  current?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}

export function ListRow({
  label,
  icon,
  mark,
  detail,
  value,
  attention,
  selected,
  current,
  onPress,
  children,
}: ListRowProps) {
  const { colors } = useTheme();
  const isStrong = selected || current;
  const content = (
    <>
      {icon ? <Icon name={icon} color={isStrong ? 'accent' : 'inkMuted'} /> : null}
      <View style={styles.label}>
        <View style={styles.name}>
          <Text variant={isStrong ? 'bodyBold' : 'body'} style={styles.text}>
            {label}
          </Text>
          {mark}
        </View>
        {detail ? (
          <Text variant="small" color="inkMuted">
            {detail}
          </Text>
        ) : null}
      </View>
      {value && attention ? (
        <View style={[styles.attention, { backgroundColor: colors.warningSoft }]}>
          <Text variant="small" color="warningSoftInk">
            {value}
          </Text>
        </View>
      ) : value ? (
        <Text variant="small" color="inkMuted">
          {value}
        </Text>
      ) : null}
      {children}
      {selected ? <Icon name="check" size={18} color="accent" /> : null}
    </>
  );
  const frame = [styles.row, { borderBottomColor: colors.rowLine }];
  if (!onPress) return <View style={frame}>{content}</View>;
  return (
    <Pressable
      role="button"
      aria-selected={selected}
      aria-current={current ? 'page' : undefined}
      onPress={onPress}
      style={({ pressed }) => [frame, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
  },
  label: { flex: 1 },
  name: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flexShrink: 1 },
  attention: { borderRadius: radius.control, paddingHorizontal: space.sm, paddingVertical: 3 },
  pressed: { opacity: 0.6 },
});
