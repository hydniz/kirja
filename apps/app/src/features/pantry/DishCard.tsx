import type { RankedDish } from '@kirja/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { useAmountText } from '@/lib/amount';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, Tag, Text } from '@/ui';
import type { DishCandidate } from './use-pantry';

const CHIPS = 6;

/** A dish that fits what is at home: what it uses, and what is missing. */
export function DishCard({
  ranked: { dish, uses, missing },
  onPlan,
}: {
  ranked: RankedDish<DishCandidate>;
  onPlan: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const amountText = useAmountText();
  const names = missing.map(({ product, quantity, unit }) =>
    [amountText({ quantity, unit }, product), product.name].filter(Boolean).join(' '),
  );
  return (
    <View style={[styles.card, { borderBottomColor: colors.line }]}>
      <Pressable
        role="link"
        onPress={() =>
          router.push({
            pathname: '/recipe/[id]',
            params: { id: dish.recipeId, variant: dish.variantId },
          })
        }
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Photo
          mediaId={dish.recipe.coverMediaId}
          size="320"
          title={dish.title}
          letterSize={20}
          style={styles.photo}
        />
        <Text variant="listTitle" style={styles.grow}>
          {dish.title}
        </Text>
      </Pressable>
      {uses.length > 0 ? (
        <View style={styles.chips}>
          {uses.slice(0, CHIPS).map((item, index) => (
            <Tag
              key={index}
              label={[amountText(item, item.product), item.product.name].filter(Boolean).join(' ')}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.foot}>
        <Text
          variant="small"
          color={missing.length === 0 ? 'positive' : 'inkMuted'}
          style={styles.grow}
        >
          {missing.length === 0
            ? t('pantry.allThere')
            : t('pantry.missing', { names: names.join(', ') })}
        </Text>
        <Button label={t('plan.add')} onPress={onPlan} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, paddingVertical: space.md, borderBottomWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pressed: { opacity: 0.6 },
  photo: { width: 48, height: 48, borderRadius: radius.control },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
