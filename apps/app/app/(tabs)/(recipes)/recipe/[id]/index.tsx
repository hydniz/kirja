import { withTour } from '@/features/tour/Tour';
import { router, useLocalSearchParams } from 'expo-router';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { Centered, RecipePage } from '@/features/recipes/RecipePage';
import { viewRecipe } from '@/features/recipes/queries';
import { useRecipe } from '@/features/recipes/use-recipe';
import { useSettings } from '@/features/settings/use-settings';
import { recipeTexts } from '@/i18n';
import { BackButton, Screen, Text } from '@/ui';

type Params = { id: string; variant?: string; version?: string; language?: string };

export default withTour('recipe', RecipeScreen);

function RecipeScreen() {
  const { t } = useTranslation();
  const { id, variant, version, language } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const settings = useSettings();
  if (data === undefined || !settings) return null;
  const view =
    data &&
    viewRecipe(
      data,
      { variantId: variant, versionId: version, language },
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
  return (
    <I18nextProvider i18n={recipeTexts(view.content.language)}>
      <RecipePage
        key={`${id}/${view.version.id}`}
        data={data}
        view={view}
        onSelect={(selection) =>
          router.setParams({
            variant: 'language' in selection ? variant : selection.variant,
            version: 'language' in selection ? version : selection.version,
            language: selection.language ?? language,
          })
        }
      />
    </I18nextProvider>
  );
}
