import { similarRecipes, type NewRecipe, type RecipeSummary } from '@kirja/core';
import { eq, isNull } from 'drizzle-orm';
import { router } from 'expo-router';
import { useDeferredValue, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useLibrary } from '@/features/library/LibraryProvider';
import { groupBy } from '@/lib/group-by';
import { space } from '@/theme/tokens';
import { Button, Notice } from '@/ui';

const { recipes, recipeVersions } = tables;

/** The recipe on this device that is most likely the same as a new one, null when there is none. */
export function useSimilar(recipe: NewRecipe, isActive: boolean): RecipeSummary | null {
  const { all } = useLibrary();
  const sources = useLive(['recipe-pages'], (orm) =>
    orm
      .select({ recipeId: recipeVersions.recipeId, source: recipeVersions.source })
      .from(recipeVersions)
      .innerJoin(recipes, eq(recipes.id, recipeVersions.recipeId))
      .where(isNull(recipes.deletedAt)),
  );
  const urls = useMemo(() => groupBy(sources ?? [], ({ recipeId }) => recipeId), [sources]);
  // Typing goes first, the search may lag behind.
  const wanted = useDeferredValue(recipe);
  return useMemo(() => {
    if (!isActive) return null;
    const urlsOf = (id: string) => (urls.get(id) ?? []).flatMap(({ source }) => source.url ?? []);
    return similarRecipes(wanted, all, urlsOf)[0] ?? null;
  }, [isActive, wanted, all, urls]);
}

/** Says that there is such a recipe already. Nobody has to act on it. */
export function SimilarNotice({
  recipe,
  onIgnore,
}: {
  recipe: RecipeSummary;
  onIgnore: () => void;
}) {
  const { t } = useTranslation();
  const { libraries } = useLibrary();
  const library = libraries.find(({ id }) => id === recipe.libraryId)?.name ?? '';
  return (
    <Notice text={t('edit.similar', { title: recipe.title, library })}>
      <View style={styles.buttons}>
        <Button label={t('edit.openSimilar')} onPress={() => router.push(`/recipe/${recipe.id}`)} />
        <Button kind="quiet" label={t('edit.notSimilar')} onPress={onIgnore} />
      </View>
    </Notice>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
