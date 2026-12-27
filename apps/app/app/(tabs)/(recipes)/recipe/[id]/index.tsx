import { withTour } from '@/features/tour/Tour';
import { router, useLocalSearchParams } from 'expo-router';
import { I18nextProvider } from 'react-i18next';
import { RecipeGone, RecipePage } from '@/features/recipes/RecipePage';
import { viewRecipe } from '@/features/recipes/queries';
import { useRecipe } from '@/features/recipes/use-recipe';
import { useSettings } from '@/features/settings/use-settings';
import { recipeTexts } from '@/i18n';

type Params = { id: string; variant?: string; version?: string; language?: string };

export default withTour('recipe', RecipeScreen);

function RecipeScreen() {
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
    return <RecipeGone />;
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
