import { compareRecipes, formatDuration, normalize, type RecipeSummary } from '@kirja/core';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Input, Text } from '@/ui';

const SHOWN = 30;

interface DishPickerProps {
  recipes: readonly RecipeSummary[];
  onPick: (recipe: RecipeSummary) => void;
  /** Something in front of a row, such as the handle it is dragged by. */
  before?: (recipe: RecipeSummary) => ReactNode;
}

/** Finds a recipe by name. What was not cooked for the longest time comes first. */
export function DishPicker({ recipes, onPick, before }: DishPickerProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const words = normalize(search).split(' ').filter(Boolean);
  const byName = compareRecipes('name', i18n.language);
  const found = recipes
    .filter((recipe) => words.every((word) => recipe.searchText.includes(word)))
    .sort((a, b) =>
      words.length > 0
        ? byName(a, b)
        : Number(b.lastCookedAt !== null) - Number(a.lastCookedAt !== null) ||
          (a.lastCookedAt ?? 0) - (b.lastCookedAt ?? 0) ||
          byName(a, b),
    )
    .slice(0, SHOWN);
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
      <View>
        {found.map((recipe) => (
          <View key={recipe.id} style={[styles.row, { borderBottomColor: colors.line }]}>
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
              <Text style={styles.name} numberOfLines={2}>
                {recipe.title}
              </Text>
              {recipe.totalMin === null ? null : (
                <Text variant="meta" color="inkMuted">
                  {formatDuration(recipe.totalMin * 60, i18n.language)}
                </Text>
              )}
            </Pressable>
          </View>
        ))}
        {found.length === 0 ? <Text color="inkMuted">{t('recipes.nothingFound')}</Text> : null}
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
});
