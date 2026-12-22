import type { RecipeVersion } from '@kirja/contracts';
import { parseIngredient, ProductCatalog, suggestNames, textLanguage } from '@kirja/core';
import { isNull } from 'drizzle-orm';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { space } from '@/theme/tokens';
import { Chip } from '@/ui';

const SHOWN = 5;

/** Names of ingredients in one language: used in recipes and, unless `onlyUsed`, the catalog. */
function useIngredientNames(language: string, onlyUsed: boolean): string[] {
  const { recipeVersions, ingredients } = tables;
  const versions = useLive(['usedIngredients'], (orm) =>
    orm
      .select({ language: recipeVersions.language, groups: recipeVersions.ingredientGroups })
      .from(recipeVersions)
      .where(isNull(recipeVersions.deletedAt)),
  ) as { language: string; groups: RecipeVersion['ingredientGroups'] }[] | undefined;
  const entries = useLive(['ingredients'], (orm) =>
    orm.select().from(ingredients).where(isNull(ingredients.deletedAt)),
  );
  return useMemo(() => {
    const used = (versions ?? [])
      .filter((version) => textLanguage(version.language) === textLanguage(language))
      .flatMap(({ groups }) =>
        groups.flatMap(({ items }) => items.map((item) => item.displayName)),
      );
    const known = onlyUsed ? [] : new ProductCatalog(entries ?? [], textLanguage(language)).names();
    return [...new Set([...known, ...used])];
  }, [versions, entries, language, onlyUsed]);
}

interface IngredientSuggestionsProps {
  /** What was typed so far, also with an amount in front. */
  text: string;
  /** Language of the names, that of the app when left out. */
  language?: string;
  /** Only names that some recipe uses, for searching. */
  onlyUsed?: boolean;
  /** Gets the text with the completed name in it. */
  onPick: (text: string) => void;
}

/** Completes the name of an ingredient. Nothing while the name is complete or unknown. */
export function IngredientSuggestions(props: IngredientSuggestionsProps) {
  // Reading all names is only worth it once someone types.
  return props.text.trim().length < 2 ? null : <Suggestions {...props} />;
}

function Suggestions({ text, language, onlyUsed = false, onPick }: IngredientSuggestionsProps) {
  const { i18n } = useTranslation();
  const spoken = language ?? i18n.language;
  const names = useIngredientNames(spoken, onlyUsed);
  const { name } = parseIngredient(text, spoken);
  const start = name ? text.lastIndexOf(name) : -1;
  const found = start < 0 ? [] : suggestNames(names, name, SHOWN);
  if (found.length === 0) return null;
  return (
    <View style={styles.chips}>
      {found.map((suggestion) => (
        <Chip
          key={suggestion}
          suggested
          selected={false}
          label={suggestion}
          onPress={() =>
            onPick(`${text.slice(0, start)}${suggestion}${text.slice(start + name.length)}`)
          }
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingVertical: space.xs },
});
