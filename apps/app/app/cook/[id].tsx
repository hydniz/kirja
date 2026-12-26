import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { CookMode, newDraft } from '@/features/cook/CookMode';
import { readDraft } from '@/features/cook/draft';
import { viewRecipe } from '@/features/recipes/queries';
import { Centered } from '@/features/recipes/RecipePage';
import { useRecipe } from '@/features/recipes/use-recipe';
import { useSettings } from '@/features/settings/use-settings';
import { recipeTexts } from '@/i18n';
import { BackButton, Screen, Text } from '@/ui';

type Params = { id: string; version?: string; servings?: string; step?: string; at?: string };

export default withTour('cook', CookScreen);

function CookScreen() {
  const { t } = useTranslation();
  const { id, version, servings, step, at } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const settings = useSettings();
  // Read on every render: coming back from a timer has to see what cook mode stored since.
  const previous = readDraft(id);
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
  const fresh = newDraft(view, wanted > 0 ? wanted : view.version.servings, previous);
  const stepIndex = step ? view.content.steps.findIndex((item) => item.id === step) : -1;
  const draft = stepIndex < 0 ? fresh : { ...fresh, step: stepIndex };
  return (
    <I18nextProvider i18n={recipeTexts(view.content.language)}>
      <CookMode key={`${draft.versionId}/${at ?? ''}`} data={data} view={view} initial={draft} />
    </I18nextProvider>
  );
}
