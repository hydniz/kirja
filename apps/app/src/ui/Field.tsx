import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Label, type Need } from './Label';

/** A label above a control that has none of its own, such as tabs or chips. */
export function Field({
  label,
  need,
  check,
  children,
}: {
  label: string;
  need?: Need;
  check?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Label text={label} need={need} check={check} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ field: { gap: space.xs } });
