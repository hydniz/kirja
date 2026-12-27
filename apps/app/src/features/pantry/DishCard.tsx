import type { RankedDish } from '@kirja/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { useProductText } from '@/lib/amount';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, Text } from '@/ui';
import type { DishCandidate } from './use-pantry';

/** Enough to see why a dish was suggested. */
const NAMED = 6;

/** A dish that fits what is at home: what it uses, and what is missing. */
export function DishCard({
  ranked: { dish, uses, missing },
  onPlan,
}: {
  ranked: RankedDish<DishCandidate>;
  onPlan: () => void;
}) {
  const { t } = useTranslation();
  const { colors, scale } = useTheme();
  const productText = useProductText();
  return (
    <View
      style={[styles.card, scale > 1 && styles.wrapping, { borderBottomColor: colors.rowLine }]}
    >
      <Pressable
        role="link"
        onPress={() =>
          router.push({
            pathname: '/recipe/[id]',
            params: { id: dish.recipeId, variant: dish.variantId },
          })
        }
        style={({ pressed }) => [styles.head, scale > 1 && styles.wide, pressed && styles.pressed]}
      >
        <Photo
          mediaId={dish.recipe.coverMediaId}
          size="320"
          title={dish.title}
          letterSize={20}
          style={styles.photo}
        />
        <View style={styles.text}>
          <Text variant="listTitle">{dish.title}</Text>
          {missing.length === 0 ? (
            <Text variant="small" color="positive">
              {t('pantry.allThere')}
            </Text>
          ) : null}
          {uses.length > 0 ? (
            <Text variant="small">
              {t('pantry.uses', { names: uses.slice(0, NAMED).map(productText).join(', ') })}
            </Text>
          ) : null}
          {missing.length > 0 ? (
            <Text variant="small" color="inkMuted">
              {t('pantry.missing', { names: missing.map(productText).join(', ') })}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Button label={t('plan.add')} onPress={onPlan} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: 1,
  },
  wrapping: { flexWrap: 'wrap', justifyContent: 'flex-end' },
  head: { flexGrow: 1, flexShrink: 1, flexBasis: 200, flexDirection: 'row', gap: space.md },
  // Large type needs the whole width of a phone, the button goes below.
  wide: { flexBasis: 260 },
  pressed: { opacity: 0.6 },
  photo: { width: 56, height: 56, borderRadius: radius.control },
  text: { flex: 1, gap: space.xs },
});
