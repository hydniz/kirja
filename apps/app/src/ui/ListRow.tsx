import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ListRowProps {
  label: string;
  icon?: IconName;
  /** Short value on the right, for example a count. */
  value?: string;
  selected?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}

export function ListRow({ label, icon, value, selected, onPress, children }: ListRowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {icon ? <Icon name={icon} color={selected ? 'accent' : 'inkMuted'} /> : null}
      <Text variant={selected ? 'bodyBold' : 'body'} style={styles.label}>
        {label}
      </Text>
      {value ? (
        <Text variant="small" color="inkMuted">
          {value}
        </Text>
      ) : null}
      {children}
      {selected ? <Icon name="check" size={18} color="accent" /> : null}
    </>
  );
  const frame = [styles.row, { borderBottomColor: colors.line }];
  if (!onPress) return <View style={frame}>{content}</View>;
  return (
    <Pressable
      role="button"
      aria-selected={selected}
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
  pressed: { opacity: 0.6 },
});
