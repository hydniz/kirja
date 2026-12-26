import { withTour } from '@/features/tour/Tour';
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
import { isWritable } from '@/features/library/use-libraries';
import {
  addPhotos,
  contentOf,
  loadVersion,
  saveTranslatedEdit,
  saveVersion,
  setRecipePlace,
} from '@/features/recipes/store';
import {
  useAuthor,
  useDefaultLibraryId,
  useOwnCopy,
  useRecipe,
} from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';

type Params = { id: string; version?: string; language?: string };

export default withTour('editor', EditRecipeScreen);

function EditRecipeScreen() {
  const { id, version, language } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const defaultLibraryId = useDefaultLibraryId();
  // The version that is edited stays the same even when a sync brings a newer one.
  const [start, setStart] = useState<RecipeView | null>(null);
  if (data && !start) {
    const view = viewRecipe(data, { versionId: version, language }, []);
    if (view) setStart(view);
  }
  if (!data || !start || defaultLibraryId === undefined) return null;
  return <EditRecipe data={data} view={start} defaultLibraryId={defaultLibraryId} />;
}

interface EditRecipeProps {
  data: RecipeData;
  view: RecipeView;
  /** Where a copy of a collection recipe goes, unless the person picks another library. */
  defaultLibraryId: string | null;
}

function EditRecipe({ data, view, defaultLibraryId }: EditRecipeProps) {
  const { t } = useTranslation();
  const { db, sync } = useApp();
  const author = useAuthor();
  const { libraries } = useLibrary();
  const ownCopy = useOwnCopy();
  const { recipe, versions } = data;
  // The collection stays as it is, saving puts the changes into an own copy.
  const fromCollection = !isWritable(data.library);
  const { variant, version, translation } = view;
  const [draft] = useState(() => toDraft(contentOf(view.content), platform.newId));
  const [before] = useState(() => toContent(draft, platform.newId));
  const [place] = useState<Place>(() => ({
    libraryId: fromCollection ? (defaultLibraryId ?? recipe.libraryId) : recipe.libraryId,
    tags: recipe.tags,
    sourceName: recipe.sourceName,
    categoryIds: data.categories.map((category) => category.id),
    photoIds: [],
  }));
  const [pending, setPending] = useState<{
    content: RecipeContent;
    place: Place;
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
  const toCopy = (recipeId: string) => () => {
    void sync.run();
    router.dismissTo({
      pathname: '/recipe/[id]',
      params: { id: recipeId, ...(translation ? { language: translation.language } : {}) },
    });
  };
  /** Copies the recipe of the collection into the place chosen in the editor. */
  const copyTo = async (next: Place) => {
    const copy = await ownCopy(recipe.id, version.id, next.libraryId);
    const copied = { ...recipe, id: copy.recipeId, libraryId: next.libraryId };
    await setRecipePlace(db, copied, next);
    if (next.photoIds.length > 0) await addPhotos(db, copy.recipeId, next.photoIds);
    return copy;
  };
  // A copy of the collection starts with the version shown, as number 1.
  const last = fromCollection
    ? 1
    : Math.max(...versions.filter((row) => row.variantId === variant.id).map((row) => row.number));
  return (
    <>
      <RecipeEditor
        isNew={false}
        heading={t('common.edit')}
        initial={draft}
        place={place}
        libraryName={(id) => libraries.find((item) => item.id === id)?.name ?? ''}
        photos={fromCollection ? undefined : <RecipePhotos recipe={recipe} photos={data.photos} />}
        onSave={async (content, next, leave) => {
          const unchanged = JSON.stringify(content) === JSON.stringify(before);
          if (fromCollection) {
            if (unchanged && JSON.stringify(next) === JSON.stringify(place)) {
              return leave(back(null));
            }
            if (unchanged) return leave(toCopy((await copyTo(next)).recipeId));
            return setPending({ content, place: next, leave });
          }
          await setRecipePlace(db, recipe, next);
          if (unchanged) return leave(back(null));
          setPending({ content, place: next, leave });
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
          if (fromCollection) {
            const copy = await copyTo(pending!.place);
            const copied = await loadVersion(db, copy.versionId, translation?.language ?? null);
            if (copied.translation && !makeOriginal) {
              await saveTranslatedEdit(db, author, copied.version, copied.translation, input);
            } else await saveVersion(db, author, copied.version.id, input);
            setPending(null);
            return leave(toCopy(copy.recipeId));
          }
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
