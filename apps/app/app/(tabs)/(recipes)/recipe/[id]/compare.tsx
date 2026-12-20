import type { RecipeVersion } from '@kirja/contracts';
import { applyTranslation, diffContent } from '@kirja/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ChangeList } from '@/features/recipes/ChangeList';
import type { RecipeData } from '@/features/recipes/queries';
import { contentOf } from '@/features/recipes/store';
import { useRecipe, useVariantName } from '@/features/recipes/use-recipe';
import { formatDate } from '@/lib/format';
import { space } from '@/theme/tokens';
import { BackButton, Button, Field, ListRow, Screen, Section, Sheet, Text } from '@/ui';

type Params = { id: string; from?: string; to?: string };

export default function CompareScreen() {
  const { t } = useTranslation();
  const { id, from, to } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const nameOf = useVariantName(data);
  const [choosing, setChoosing] = useState<'from' | 'to' | null>(null);
  if (!data) return null;
  const { versions, variants, recipe } = data;
  const after = versions.find((row) => row.id === to) ?? versions[0];
  const before = versions.find((row) => row.id === from) ?? versions[1] ?? after;
  if (!after || !before) return null;

  const labelOf = (version: RecipeVersion) => {
    const variant = variants.find((row) => row.id === version.variantId);
    const name = variant && variants.length > 1 ? nameOf(variant, recipe.originalLanguage) : null;
    return [name, `V${version.number}`].filter(Boolean).join(' ');
  };
  const changes = diffContent(inLanguage(data, before, after.language), contentOf(after));
  const sections = [
    ['compare.other', changes.filter(({ target }) => target !== 'ingredient' && target !== 'step')],
    ['recipe.ingredients', changes.filter(({ target }) => target === 'ingredient')],
    ['recipe.steps', changes.filter(({ target }) => target === 'step')],
  ] as const;
  const chosen = choosing === 'from' ? before : after;
  return (
    <Screen title={t('compare.title')} before={<BackButton fallback={`/recipe/${id}/versions`} />}>
      <View style={styles.pickers}>
        <Field label={t('compare.from')}>
          <Button label={labelOf(before)} onPress={() => setChoosing('from')} />
        </Field>
        <Field label={t('compare.to')}>
          <Button label={labelOf(after)} onPress={() => setChoosing('to')} />
        </Field>
      </View>
      {changes.length === 0 ? <Text color="inkMuted">{t('compare.none')}</Text> : null}
      {sections.map(([title, list]) =>
        list.length === 0 ? null : (
          <Section key={title} title={t(title)}>
            <ChangeList changes={list} language={after.language} />
          </Section>
        ),
      )}
      <Sheet
        open={choosing !== null}
        onClose={() => setChoosing(null)}
        title={t(choosing === 'from' ? 'compare.from' : 'compare.to')}
      >
        {versions
          .slice()
          .sort((a, b) => position(data, a) - position(data, b) || b.number - a.number)
          .map((version) => (
            <ListRow
              key={version.id}
              label={labelOf(version)}
              value={formatDate(version.createdAt)}
              selected={version.id === chosen.id}
              onPress={() => {
                router.setParams({ [choosing!]: version.id });
                setChoosing(null);
              }}
            />
          ))}
      </Sheet>
    </Screen>
  );
}

const position = ({ variants }: RecipeData, version: RecipeVersion) =>
  variants.findIndex((row) => row.id === version.variantId);

/** A version in the given language where it has that translation, so that texts are comparable. */
function inLanguage({ translations }: RecipeData, version: RecipeVersion, language: string) {
  const content = contentOf(version);
  const translation = translations.find(
    (row) => row.versionId === version.id && row.language === language,
  );
  return translation ? applyTranslation(content, translation) : content;
}

const styles = StyleSheet.create({
  pickers: { flexDirection: 'row', gap: space.xl, flexWrap: 'wrap' },
});
