import { recipeToMarkdown, recipeToText } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LibraryPicker } from '@/features/library/LibrarySheets';
import { useLibrary } from '@/features/library/LibraryProvider';
import { isWritable } from '@/features/library/use-libraries';
import { useServerFeatures } from '@/features/ai/features';
import { useStartRecipeTask } from '@/features/ai/start-recipe-task';
import { describeDeviation } from '@/features/cook/describe';
import { useMembers } from '@/features/household/use-household';
import { useShopper, useWishes } from '@/features/plan/use-plan';
import { wishFor } from '@/features/plan/wishes';
import { useApp, useUser } from '@/features/session/AppProvider';
import { isWeb } from '@/lib/platform';
import { shareFile, shareText } from '@/lib/share';
import { Confirm, ListRow, Sheet, type Undo } from '@/ui';
import type { RecipeData, RecipeView } from './queries';
import { printRecipe } from './RecipePrint';
import { copyRecipe, deleteRecipes, moveRecipes, restoreRecipes, saveForLater } from './store';
import { useAuthor, useIsSaved, useOwnCopy } from './use-recipe';
import { ShareLinkSheet } from './ShareLinkSheet';
import { VariantSheet } from './VariantSheet';

interface RecipeMenuProps {
  open: boolean;
  onClose: () => void;
  data: RecipeData;
  view: RecipeView;
  onSelect: (selection: { variant?: string; version?: string }) => void;
  onUndo: (undo: Undo) => void;
}

type Follow = 'move' | 'copy' | 'delete' | 'newVariant' | 'variant' | 'link';

const fileName = (title: string) =>
  `${
    title
      .normalize('NFKD')
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'kirja'
  }.md`;

/** Everything one can do with a recipe that is not needed every time. */
export function RecipeMenu({ open, onClose, data, view, onSelect, onUndo }: RecipeMenuProps) {
  const { t } = useTranslation();
  const { db } = useApp();
  const user = useUser();
  const isSaved = useIsSaved(data.recipe.id);
  const author = useAuthor();
  const ownCopy = useOwnCopy();
  const [follow, setFollow] = useState<Follow | null>(null);
  const [copied, setCopied] = useState(false);
  const { setUndo } = useLibrary();
  const { recipe, library } = data;
  const { variant, version, content } = view;
  const writable = isWritable(library);
  const features = useServerFeatures();
  const start = useStartRecipeTask();
  const shopper = useShopper();
  // Who lives alone has nobody to tell.
  const isShared = (useMembers(shopper?.householdId ?? '')?.length ?? 0) > 1;
  const isWished = useWishes()?.some((wish) => wish.isMine && wish.recipeId === recipe.id) ?? false;
  const cooked = data.sessions.filter((session) => session.variantId === variant.id);

  function suggest() {
    onClose();
    start.improvements(
      { recipeId: recipe.id, versionId: version.id, content },
      [...cooked].sort((a, b) => b.finishedAt - a.finishedAt),
      (session) =>
        session.deviations.map((deviation) => describeDeviation(deviation, t, content.language)),
    );
  }

  function wish() {
    if (!shopper) return;
    const save = (value: boolean) =>
      void wishFor(db, shopper, { id: recipe.id, title: content.title }, value);
    onClose();
    save(!isWished);
    onUndo({
      message: t(isWished ? 'plan.wishTaken' : 'plan.wished'),
      undo: () => save(isWished),
    });
  }

  function tidy() {
    onClose();
    start.tidy({ recipeId: recipe.id, versionId: version.id, content }, data.categories);
  }

  const print = (isLarge: boolean) => {
    onClose();
    printRecipe(isLarge);
  };
  const next = (action: Follow) => {
    onClose();
    setFollow(action);
  };
  const go = (path: 'photos' | 'translate') => {
    onClose();
    router.push({
      pathname: `/recipe/[id]/${path}`,
      params: { id: recipe.id, version: version.id },
    });
  };
  const end = () => setFollow(null);
  return (
    <>
      <Sheet open={open} onClose={onClose} title={content.title}>
        <ListRow
          label={t(isSaved ? 'recipe.saved' : 'recipe.save')}
          icon="bookmark"
          selected={isSaved}
          onPress={() => {
            onClose();
            void saveForLater(db, user.id, recipe.id, !isSaved);
          }}
        />
        {isShared ? (
          <ListRow
            label={t(isWished ? 'plan.takeWish' : 'plan.wish')}
            icon="heart"
            selected={isWished}
            onPress={wish}
          />
        ) : null}
        <ListRow label={t('recipe.newVariant')} icon="plus" onPress={() => next('newVariant')} />
        {writable ? (
          <>
            <ListRow label={t('recipe.variant')} icon="filter" onPress={() => next('variant')} />
            <ListRow label={t('recipe.translate')} icon="edit" onPress={() => go('translate')} />
            {features?.can.recipes && cooked.length > 0 ? (
              <ListRow label={t('ai.suggest')} icon="document" onPress={suggest} />
            ) : null}
            {features?.can.recipes ? (
              <ListRow label={t('ai.tidy')} icon="check" onPress={tidy} />
            ) : null}
            <ListRow label={t('recipe.photos')} icon="image" onPress={() => go('photos')} />
          </>
        ) : null}
        <ListRow
          label={t('meal.title')}
          icon="clock"
          onPress={() => {
            onClose();
            router.push({
              pathname: '/meal',
              params: { recipes: recipe.id, variant: variant.id },
            });
          }}
        />
        <ListRow
          label={t('recipe.share')}
          icon="share"
          value={copied ? t('common.copied') : undefined}
          onPress={() => void shareText(recipeToText(content)).then(setCopied)}
        />
        {writable ? (
          <ListRow label={t('shareLink.title')} icon="link" onPress={() => next('link')} />
        ) : null}
        <ListRow
          label={t('recipe.markdown')}
          icon="document"
          onPress={() => {
            onClose();
            void shareFile(
              fileName(content.title),
              recipeToMarkdown(content, version.source),
              'text/markdown',
            );
          }}
        />
        {isWeb ? (
          <>
            <ListRow label={t('recipe.print')} icon="print" onPress={() => print(false)} />
            <ListRow label={t('recipe.printLarge')} icon="print" onPress={() => print(true)} />
          </>
        ) : null}
        <ListRow label={t('recipe.copy')} icon="copy" onPress={() => next('copy')} />
        {writable ? (
          <>
            <ListRow label={t('recipe.move')} icon="recipes" onPress={() => next('move')} />
            <ListRow label={t('common.delete')} icon="trash" onPress={() => next('delete')} />
          </>
        ) : null}
      </Sheet>
      <LibraryPicker
        open={follow === 'move' || follow === 'copy'}
        onClose={end}
        title={t(follow === 'copy' ? 'recipes.copyTo' : 'recipes.moveTo')}
        except={follow === 'move' ? library.id : undefined}
        onPick={(target) => {
          void (async () => {
            if (follow === 'move') await moveRecipes(db, [recipe.id], target.id);
            else {
              const id = await copyRecipe(db, author, recipe.id, target.id);
              router.push(`/recipe/${id}`);
            }
            end();
          })();
        }}
      />
      <VariantSheet
        open={follow === 'newVariant' || follow === 'variant'}
        onClose={end}
        variant={follow === 'variant' ? variant : null}
        versionId={version.id}
        recipeId={recipe.id}
        content={content}
        isDefault={recipe.defaultVariantId === variant.id}
        ownCopy={writable ? undefined : () => ownCopy(recipe.id, version.id)}
        onCreated={({ recipeId, variantId, versionId }) => {
          if (recipeId) router.replace({ pathname: '/recipe/[id]', params: { id: recipeId } });
          else onSelect({ variant: variantId });
          router.push({
            pathname: '/recipe/[id]/edit',
            // Written in the language that was read, not in the one of the original.
            params: {
              id: recipeId ?? recipe.id,
              version: versionId,
              language: content.language,
            },
          });
        }}
        onDeleted={() => onSelect({})}
      />
      <ShareLinkSheet
        open={follow === 'link'}
        onClose={end}
        recipeId={recipe.id}
        variantId={variant.id}
      />
      <Confirm
        open={follow === 'delete'}
        onClose={end}
        title={t('recipes.deleteTitle', { count: 1 })}
        text={t('recipes.deleteText')}
        action={t('common.delete')}
        onConfirm={async () => {
          await deleteRecipes(db, [recipe.id]);
          setUndo({
            message: t('recipes.deleted', { count: 1 }),
            undo: () => void restoreRecipes(db, [recipe.id]),
          });
          router.dismissTo('/');
        }}
      />
    </>
  );
}
