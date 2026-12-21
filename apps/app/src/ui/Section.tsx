import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { CheckMark } from './Label';
import { Text } from './Text';

/** A titled part of a longer page. */
export function Section({
  title,
  action,
  check,
  children,
}: {
  title: string;
  action?: ReactNode;
  /** The content was filled in by a draft with little certainty. */
  check?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="heading" style={styles.title}>
          {title}
        </Text>
        {check ? <CheckMark /> : null}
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
