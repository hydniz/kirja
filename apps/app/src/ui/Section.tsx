import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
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
  const isLarge = useTheme().scale > 1;
  return (
    <View style={styles.section}>
      <View style={[styles.header, isLarge && styles.wrapping]}>
        <View style={[styles.title, isLarge && styles.wide]}>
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
  wrapping: { flexWrap: 'wrap' },
  // Next to its buttons while both fit, above them otherwise.
  wide: { flexBasis: 'auto', flexShrink: 0, maxWidth: '100%' },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  text: { flexShrink: 1 },
});
