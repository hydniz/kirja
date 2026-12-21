import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { CookMode, newDraft } from '@/features/cook/CookMode';
import { readDraft } from '@/features/cook/draft';
import { viewRecipe } from '@/features/recipes/queries';
import { Centered } from '@/features/recipes/RecipePage';
import { useRecipe } from '@/features/recipes/use-recipe';
import { useSettings } from '@/features/settings/use-settings';
import { recipeTexts } from '@/i18n';
import { BackButton, Screen, Text } from '@/ui';

type Params = { id: string; version?: string; servings?: string };

export default function CookScreen() {
  const { t } = useTranslation();
  const { id, version, servings } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const settings = useSettings();
  const [previous] = useState(() => readDraft(id));
  if (data === undefined || !settings) return null;
  const view =
    data &&
    viewRecipe(
      data,
      { versionId: version ?? previous?.versionId, language: previous?.language },
      settings.recipeLanguages,
    );
  if (!data || !view) {
    return (
      <Screen title="" before={<BackButton />}>
        <Centered>
          <Text color="inkMuted">{t('recipe.gone')}</Text>
        </Centered>
      </Screen>
    );
  }
  const wanted = Number(servings);
  const draft = newDraft(view, wanted > 0 ? wanted : view.version.servings, previous);
  return (
    <I18nextProvider i18n={recipeTexts(view.content.language)}>
      <CookMode key={draft.versionId} data={data} view={view} initial={draft} />
    </I18nextProvider>
  );
}
