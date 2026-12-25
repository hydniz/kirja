import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui';

interface PlaceCardProps {
  title: string;
  count: number;
  action: ReactNode;
  children: ReactNode;
}

/** One part of the pantry with everything in it. */
export function PlaceCard({ title, count, action, children }: PlaceCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <View style={styles.head}>
        <Text variant="heading" role="heading" aria-level={2} style={styles.title}>
          {title}
        </Text>
        <Text variant="small" color="inkMuted">
          {count > 0 ? String(count) : t('pantry.nothingHere')}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: space.lg,
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  title: { flex: 1 },
});
