import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@/theme/tokens';
import { useSpotScroller } from './Spot';
import { Text } from './Text';

export interface ScreenProps {
  title: string;
  before?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}

export function Screen({ title, before, actions, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      ref={useSpotScroller()}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xxl },
      ]}
    >
      <View style={styles.header}>
        {before}
        <Text variant="title" style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {actions}
      </View>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  // The serif sits high in its line, this centers it next to buttons.
  title: { flex: 1, paddingTop: 4 },
});
