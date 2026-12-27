import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { useHelp } from './Help';
import { CheckMark } from './Label';
import { Text } from './Text';

/** A titled part of a longer page. */
export function Section({
  title,
  action,
  check,
  help,
  children,
}: {
  title: string;
  action?: ReactNode;
  /** The content was filled in by a draft with little certainty. */
  check?: boolean;
  /** Explains the part when someone asks for it. */
  help?: string;
  children: ReactNode;
}) {
  const explained = useHelp(title, help);
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.title}>
          <Text variant="heading" style={styles.text}>
            {title}
          </Text>
          {explained.button}
        </View>
        {check ? <CheckMark /> : null}
        {action}
      </View>
      {explained.text}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md, marginTop: space.md },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: space.md },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  text: { flexShrink: 1 },
});
