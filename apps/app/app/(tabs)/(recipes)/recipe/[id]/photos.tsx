import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RecipePhotos } from '@/features/recipes/RecipePhotos';
import { useRecipe } from '@/features/recipes/use-recipe';
import { BackButton, Screen } from '@/ui';

export default function PhotosScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useRecipe(id);
  if (!data) return null;
  return (
    <Screen title={t('recipe.photos')} before={<BackButton fallback={`/recipe/${id}`} />}>
      <RecipePhotos recipe={data.recipe} photos={data.photos} />
    </Screen>
  );
}
