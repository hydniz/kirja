import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Text } from './Text';

/** A label above a control that has none of its own, such as tabs or chips. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="meta" color="inkMuted">
        {label}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ field: { gap: space.xs } });
