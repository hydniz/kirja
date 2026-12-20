import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Text } from './Text';

/** A titled part of a longer page. */
export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="heading" style={styles.title}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md, marginTop: space.md },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: space.md },
  title: { flex: 1 },
});
