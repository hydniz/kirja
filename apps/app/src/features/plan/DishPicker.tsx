import {
  compareRecipes,
  containsWords,
  correctSearch,
  formatDuration,
  normalize,
  type RecipeSummary,
} from '@kirja/core';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Input, Text } from '@/ui';
import type { Wish } from './wishes';

const SHOWN = 30;

interface DishPickerProps {
  recipes: readonly RecipeSummary[];
  /** What someone in the household asked for, shown first. */
  wishes?: readonly Wish[];
  onPick: (recipe: RecipeSummary) => void;
  /** Something in front of a row, such as the handle it is dragged by. */
  before?: (recipe: RecipeSummary) => ReactNode;
}

/** Finds a recipe by name. What was not cooked for the longest time comes first. */
export function DishPicker({ recipes, wishes = [], onPick, before }: DishPickerProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const isSearching = normalize(search) !== '';
  const byName = compareRecipes('name', i18n.language);
  const matching = (words: string) =>
    recipes.filter((recipe) => containsWords(recipe.searchText, words));
  const exact = matching(search);
  const corrected =
    exact.length === 0 && isSearching
      ? correctSearch(
          search,
          recipes.map((recipe) => recipe.searchText),
        )
      : null;
  const wished = isSearching ? [] : wishes;
  const found = (corrected === null ? exact : matching(corrected))
    .filter((recipe) => !wished.some((wish) => wish.recipeId === recipe.id))
    .sort((a, b) =>
      isSearching
        ? byName(a, b)
        : Number(b.lastCookedAt !== null) - Number(a.lastCookedAt !== null) ||
          (a.lastCookedAt ?? 0) - (b.lastCookedAt ?? 0) ||
          byName(a, b),
    )
    .slice(0, SHOWN);
  const row = (recipe: RecipeSummary, wishedBy?: string) => (
    <View key={recipe.id} style={[styles.row, { borderBottomColor: colors.rowLine }]}>
      {before?.(recipe)}
      <Pressable
        role="button"
        onPress={() => onPick(recipe)}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <Photo
          mediaId={recipe.coverMediaId}
          size="320"
          title={recipe.title}
          letterSize={18}
          style={styles.photo}
        />
        <View style={styles.name}>
          <Text numberOfLines={2}>{recipe.title}</Text>
          {wishedBy ? (
            <Text variant="small" color="inkMuted">
              {t('plan.wishedBy', { names: wishedBy })}
            </Text>
          ) : null}
        </View>
        {recipe.totalMin === null ? null : (
          <Text variant="meta" color="inkMuted">
            {formatDuration(recipe.totalMin * 60, i18n.language)}
          </Text>
        )}
      </Pressable>
    </View>
  );
  return (
    <View style={styles.picker}>
      <Input
        label={t('recipes.search')}
        hideLabel
        icon="search"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="search"
      />
      {corrected !== null && found.length > 0 ? (
        <Text variant="small" color="inkMuted" role="status">
          {t('recipes.corrected')}
        </Text>
      ) : null}
      {wished.length > 0 ? (
        <View>
          <Text variant="overline" color="inkMuted" role="heading" aria-level={3}>
            {t('plan.wishes')}
          </Text>
          {wished.map((wish) => {
            const recipe = recipes.find(({ id }) => id === wish.recipeId);
            const names = new Intl.ListFormat(i18n.language).format(wish.names);
            if (recipe) return row(recipe, names);
            return (
              <View
                key={wish.recipeId}
                style={[styles.unknown, { borderBottomColor: colors.rowLine }]}
              >
                <Text>{wish.title}</Text>
                <Text variant="small" color="inkMuted">
                  {t('plan.wishHidden', { names })}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
      <View>
        {wished.length > 0 && found.length > 0 ? (
          <Text variant="overline" color="inkMuted" role="heading" aria-level={3}>
            {t('plan.otherDishes')}
          </Text>
        ) : null}
        {found.map((recipe) => row(recipe))}
        {found.length === 0 && wished.length === 0 ? (
          <Text color="inkMuted">{t('recipes.nothingFound')}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
  pressed: { opacity: 0.6 },
  photo: { width: 40, height: 40, borderRadius: radius.control },
  name: { flex: 1 },
  unknown: { gap: space.xs, paddingVertical: 10, borderBottomWidth: 1 },
});
