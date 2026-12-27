import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { useHelp } from './Help';
import { useSpotScroller } from './Spot';
import { Text } from './Text';

export interface ScreenProps {
  title: string;
  before?: ReactNode;
  actions?: ReactNode;
  /** Explains the page when someone asks for it. */
  help?: string;
  /** Uses more of a large screen, for what stands next to each other. */
  wide?: boolean;
  children?: ReactNode;
}

export function Screen({ title, before, actions, help, wide, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const isLarge = useTheme().scale > 1;
  const explained = useHelp(title, help);
  return (
    <ScrollView
      ref={useSpotScroller()}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        wide && styles.spread,
        { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xxl },
      ]}
    >
      <View style={[styles.header, isLarge && styles.wrapping]}>
        {before}
        <View style={[styles.title, isLarge && styles.wide]}>
          <Text variant="title" style={styles.text} numberOfLines={2}>
            {title}
          </Text>
          {explained.button}
        </View>
        {actions}
      </View>
      {explained.text}
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    gap: space.lg,
  },
  spread: { maxWidth: 1160 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  // The serif sits high in its line, this centers it next to buttons.
  text: { flexShrink: 1, paddingTop: 4 },
  // With large type the buttons go below a title that needs the room.
  wrapping: { flexWrap: 'wrap' },
  // Next to its buttons while both fit, above them otherwise.
  wide: { flexBasis: 'auto', flexShrink: 0, maxWidth: '100%' },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
