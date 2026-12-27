import type { Origin } from '@kirja/contracts';
import { formatDuration, type RecipeSummary } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { formatAgo, formatRating } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Icon, Tag, Text } from '@/ui';

const NEW_FOR = 7 * 24 * 60 * 60 * 1000;

export function OriginTag({ origin, onPress }: { origin: Origin; onPress?: () => void }) {
  const { t } = useTranslation();
  if (origin !== 'ai' && origin !== 'ai_edited') return null;
  return (
    <Tag
      kind="quiet"
      label={t(origin === 'ai' ? 'origin.ai' : 'origin.aiEdited')}
      onPress={onPress}
    />
  );
}

interface RecipeRowProps {
  recipe: RecipeSummary;
  /** False for recipes that were not added by anyone the reader knows. */
  canBeNew: boolean;
  /** The recipe shown next to the list. */
  isOpen: boolean;
  /** What the list is sorted by, when the row does not show it anyway. */
  fact?: string;
  /** Undefined while nothing can be chosen. */
  selected?: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

export function RecipeRow({
  recipe,
  canBeNew,
  isOpen,
  fact,
  selected,
  onPress,
  onLongPress,
}: RecipeRowProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const now = useNow(60 * 60 * 1000);
  const { totalMin, variantCount, lastCookedAt, rating } = recipe;
  const isNew = canBeNew && lastCookedAt === null && now - recipe.createdAt < NEW_FOR;
  return (
    <Pressable
      role={selected === undefined ? 'link' : 'checkbox'}
      aria-checked={selected}
      aria-current={isOpen ? 'page' : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.rowLine },
        isOpen && { backgroundColor: colors.chip },
        pressed && styles.pressed,
      ]}
    >
      <Photo
        mediaId={recipe.coverMediaId}
        size="320"
        title={recipe.title}
        letterSize={24}
        style={styles.photo}
      />
      <View style={styles.main}>
        <View style={styles.title}>
          <Text variant="listTitle" numberOfLines={2} style={styles.name}>
            {recipe.title}
          </Text>
          <OriginTag origin={recipe.origin} />
          {recipe.isSaved ? (
            <View role="img" aria-label={t('recipe.saved')}>
              <Icon name="bookmark" size={14} color="accent" />
            </View>
          ) : null}
        </View>
        <View style={styles.meta}>
          {fact ? <Text variant="meta">{fact}</Text> : null}
          {totalMin === null ? null : (
            <Text variant="meta" color="inkMuted">
              {formatDuration(totalMin * 60, i18n.language)}
            </Text>
          )}
          {variantCount > 1 ? (
            <Text variant="meta" color="inkMuted">
              {t('recipes.variants', { count: variantCount })}
            </Text>
          ) : null}
          {lastCookedAt === null ? null : (
            <Text variant="meta" color="inkMuted">
              {formatAgo(lastCookedAt)}
            </Text>
          )}
          {isNew ? (
            <Text variant="meta" color="accent">
              {t('recipes.isNew')}
            </Text>
          ) : null}
        </View>
      </View>
      {selected === undefined ? (
        rating === null ? null : (
          <View
            style={styles.rating}
            role="img"
            aria-label={t('recipes.rating', { rating: formatRating(rating) })}
          >
            <Icon name="star" size={13} color="accent" />
            <Text variant="small">{formatRating(rating)}</Text>
          </View>
        )
      ) : (
        <View
          style={[
            styles.box,
            { borderColor: selected ? colors.ink : colors.lineStrong },
            selected && { backgroundColor: colors.ink },
          ]}
        >
          {selected ? <Icon name="check" size={16} color="bg" /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: space.md,
    paddingHorizontal: space.xl,
    borderBottomWidth: 1,
  },
  pressed: { opacity: 0.7 },
  photo: { width: 56, height: 56, borderRadius: radius.control },
  main: { flex: 1, gap: 4 },
  title: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  name: { flexShrink: 1 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  box: {
    width: 24,
    height: 24,
    borderWidth: 1,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
