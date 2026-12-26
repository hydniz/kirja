import { withTour } from '@/features/tour/Tour';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLibrary } from '@/features/library/LibraryProvider';
import { isWritable } from '@/features/library/use-libraries';
import { newDraft } from '@/features/recipes/editor/draft';
import { RecipeEditor } from '@/features/recipes/editor/RecipeEditor';
import { createRecipe, manualSource } from '@/features/recipes/store';
import { useAuthor } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { platform } from '@/lib/platform';

export default withTour('editor', NewRecipeScreen);

function NewRecipeScreen() {
  const { t, i18n } = useTranslation();
  const { db, sync } = useApp();
  const author = useAuthor();
  const settings = useSettings();
  const { library, libraries } = useLibrary();
  const [draft] = useState(() => newDraft(i18n.language, platform.newId));
  const [place] = useState(() => {
    const writable = libraries.filter(isWritable);
    const target =
      library && isWritable(library)
        ? library
        : (writable.find(({ id }) => id === settings?.defaultLibraryId) ?? writable[0]);
    return {
      libraryId: target?.id ?? '',
      tags: [],
      sourceName: null,
      categoryIds: [],
      photoIds: [],
    };
  });
  return (
    <RecipeEditor
      isNew
      heading={t('edit.new')}
      initial={draft}
      place={place}
      libraryName={(id) => libraries.find((item) => item.id === id)?.name ?? ''}
      onSave={async (content, { libraryId, tags, sourceName, categoryIds, photoIds }, leave) => {
        const { recipeId } = await createRecipe(db, author, {
          libraryId,
          content,
          tags,
          sourceName,
          categoryIds,
          photoIds,
          origin: 'user',
          source: manualSource,
        });
        void sync.run();
        leave(() => router.replace(`/recipe/${recipeId}`));
      }}
    />
  );
}
