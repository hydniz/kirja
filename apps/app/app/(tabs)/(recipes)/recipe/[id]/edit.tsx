import { router, useLocalSearchParams } from 'expo-router';
import type { RecipeContent } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLibrary } from '@/features/library/LibraryProvider';
import { toContent, toDraft } from '@/features/recipes/editor/draft';
import { RecipeEditor, type Place } from '@/features/recipes/editor/RecipeEditor';
import { SaveSheet } from '@/features/recipes/editor/SaveSheet';
import { viewRecipe, type RecipeData, type RecipeView } from '@/features/recipes/queries';
import { RecipePhotos } from '@/features/recipes/RecipePhotos';
import {
  contentOf,
  saveTranslatedEdit,
  saveVersion,
  setRecipePlace,
} from '@/features/recipes/store';
import { useAuthor, useRecipe } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';

type Params = { id: string; version?: string; language?: string };

export default function EditRecipeScreen() {
  const { id, version, language } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  // The version that is edited stays the same even when a sync brings a newer one.
  const [start, setStart] = useState<RecipeView | null>(null);
  if (data && !start) {
    const view = viewRecipe(data, { versionId: version, language }, []);
    if (view) setStart(view);
  }
  if (!data || !start) return null;
  return <EditRecipe data={data} view={start} />;
}

function EditRecipe({ data, view }: { data: RecipeData; view: RecipeView }) {
  const { t } = useTranslation();
  const { db, sync } = useApp();
  const author = useAuthor();
  const { libraries } = useLibrary();
  const { recipe, versions } = data;
  const { variant, version, translation } = view;
  const [draft] = useState(() => toDraft(contentOf(view.content), platform.newId));
  const [before] = useState(() => toContent(draft, platform.newId));
  const [place] = useState<Place>(() => ({
    libraryId: recipe.libraryId,
    tags: recipe.tags,
    categoryIds: data.categories.map((category) => category.id),
    photoIds: [],
  }));
  const [pending, setPending] = useState<{
    content: RecipeContent;
    leave: (go: () => void) => void;
  } | null>(null);

  const back = (versionId: string | null) => () => {
    void sync.run();
    // A pinned version stays the best one, the new one is shown all the same.
    const isPinned = versionId !== null && variant.bestVersionId !== null;
    router.dismissTo({
      pathname: '/recipe/[id]',
      params: {
        id: recipe.id,
        variant: variant.id,
        ...(isPinned ? { version: versionId } : {}),
        ...(translation ? { language: translation.language } : {}),
      },
    });
  };
  const last = Math.max(
    ...versions.filter((row) => row.variantId === variant.id).map((row) => row.number),
  );
  return (
    <>
      <RecipeEditor
        isNew={false}
        heading={t('common.edit')}
        initial={draft}
        place={place}
        libraryName={(id) => libraries.find((item) => item.id === id)?.name ?? ''}
        photos={<RecipePhotos recipe={recipe} photos={data.photos} />}
        onSave={async (content, next, leave) => {
          await setRecipePlace(db, recipe, next);
          if (JSON.stringify(content) === JSON.stringify(before)) return leave(back(null));
          setPending({ content, leave });
        }}
      />
      <SaveSheet
        content={pending?.content ?? null}
        before={before}
        number={last + 1}
        originalLanguage={translation ? version.language : null}
        onClose={() => setPending(null)}
        onSave={async ({ isMinor, changeNote, makeOriginal }) => {
          const { content, leave } = pending!;
          const input = { content, isMinor, changeNote };
          const id =
            translation && !makeOriginal
              ? await saveTranslatedEdit(db, author, version, translation, input)
              : await saveVersion(db, author, version.id, input);
          setPending(null);
          leave(back(id));
        }}
      />
    </>
  );
}
