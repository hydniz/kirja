import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Text } from './Text';

/** Something a person should know, shown where it matters. */
export function Notice({ text, children }: { text: string; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View role="status" style={[styles.box, { backgroundColor: colors.warningSoft }]}>
      <Text variant="small" color="warningSoftInk" style={styles.text}>
        {text}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    minHeight: 44,
    borderRadius: radius.control,
  },
  // Leaves the line to a button only when both have room.
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 180 },
});
