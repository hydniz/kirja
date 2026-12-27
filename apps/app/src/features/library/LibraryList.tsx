import { formatNumber, type RecipeSummary } from '@kirja/core';
import { router, useGlobalSearchParams } from 'expo-router';
import { memo, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveHousehold } from '@/features/household/use-household';
import { NewRecipeSheet } from '@/features/imports/NewRecipeSheet';
import { Photo } from '@/features/photos/Photo';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { dishOf, PlanDishSheet, type DishToPlan } from '@/features/plan/PlanDishSheet';
import { removeEntry } from '@/features/plan/store';
import { useShopper } from '@/features/plan/use-plan';
import {
  archiveRecipes,
  copyRecipe,
  deleteRecipes,
  moveRecipes,
  returnRecipes,
  restoreRecipes,
  saveForLater,
} from '@/features/recipes/store';
import { useApp, useUser } from '@/features/session/AppProvider';
import { withTour } from '@/features/tour/Tour';
import { formatDayLong, formatMoney } from '@/lib/format';
import { useShortcut } from '@/lib/use-shortcut';
import { useSimpleView, useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
  Button,
  Chip,
  Confirm,
  Icon,
  Reach,
  IconButton,
  Input,
  Notice,
  ListRow,
  Sheet,
  Spot,
  Text,
  useSpot,
  useWideLayout,
  UndoBar,
  type InputHandle,
} from '@/ui';
import { useCookingElsewhere } from '@/features/cook/use-draft';
import { FilterSheet } from './FilterSheet';
import { useLibrary } from './LibraryProvider';
import { LibraryPicker, LibrarySwitcher } from './LibrarySheets';
import { RecipeRow } from './RecipeRow';
import { SortSheet } from './SortSheet';
import { SwipeRow, type SwipeAction } from './SwipeRow';
import { isWritable } from './use-libraries';
import { WordSearch } from './WordSearch';

const FAVORITES = 3;

/** The list of recipes with everything to find one. */
export const LibraryList = withTour('library', List);

function List() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { id: openId } = useGlobalSearchParams<{ id?: string }>();
  const { db } = useApp();
  const shopper = useShopper();
  const { recipes, untimed, library, libraries, inLibrary, selection, toggleSelected, isArchive } =
    useLibrary();
  const { undo, setUndo, sort, costs, activeFilters, resetFilter } = useLibrary();
  const clearUndo = useCallback(() => setUndo(null), [setUndo]);
  const [moving, setMoving] = useState<RecipeSummary | null>(null);
  const [planning, setPlanning] = useState<DishToPlan | null>(null);
  // Everything in the collection arrived at once, "new" would mark all of it.
  const shared = new Set(libraries.filter((item) => !isWritable(item)).map((item) => item.id));

  const archive = useCallback(
    (recipe: RecipeSummary, value: boolean) => {
      void archiveRecipes(db, [recipe.id], value);
      setUndo({
        message: t(value ? 'recipes.archived' : 'recipes.restored', { title: recipe.title }),
        undo: () => void archiveRecipes(db, [recipe.id], !value),
      });
    },
    [db, t, setUndo],
  );
  const factOf = ({ id }: RecipeSummary): string | undefined => {
    const { price, kcal } = costs.costs.get(id) ?? {};
    if (sort === 'price' && price != null) {
      return t('recipes.pricePerServing', { price: formatMoney(price, costs.currency) });
    }
    if (sort === 'energy' && kcal != null) {
      const text = formatNumber(Math.round(kcal), i18n.language, false);
      return t('recipes.kcalPerServing', { kcal: text });
    }
    return undefined;
  };
  // Until the sums are there nothing is missing yet.
  const unknown =
    costs.costs.size > 0 ? recipes.filter((recipe) => factOf(recipe) === undefined).length : 0;
  return (
    <View style={styles.page}>
      <FlatList
        data={recipes}
        keyExtractor={(recipe) => recipe.id}
        renderItem={({ item, index }) => {
          const row = (
            <Row
              recipe={item}
              isArchive={isArchive}
              isShared={shared.has(item.libraryId)}
              isOpen={item.id === openId}
              fact={factOf(item)}
              selected={selection?.has(item.id)}
              onToggle={toggleSelected}
              onArchive={archive}
              onMove={setMoving}
              onPlan={setPlanning}
            />
          );
          return index === 0 ? <Spot name="library.row">{row}</Spot> : row;
        }}
        ListHeaderComponent={<Header />}
        ListEmptyComponent={
          <View style={styles.nothing}>
            <Text color="inkMuted">
              {t(
                inLibrary.length > 0
                  ? 'recipes.nothingFound'
                  : library !== null
                    ? 'recipes.emptyLibrary'
                    : 'recipes.empty',
              )}
            </Text>
            {inLibrary.length > 0 && activeFilters > 0 ? (
              <Button label={t('recipes.resetFilters')} onPress={resetFilter} />
            ) : null}
          </View>
        }
        ListFooterComponent={
          untimed > 0 || unknown > 0 ? (
            <Text variant="small" color="inkMuted" style={styles.empty}>
              {[
                untimed > 0 ? t('recipes.untimed', { count: untimed }) : '',
                unknown > 0
                  ? t(sort === 'price' ? 'recipes.unpriced' : 'recipes.noKcal', { count: unknown })
                  : '',
              ]
                .join(' ')
                .trim()}
            </Text>
          ) : undefined
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={12}
        // Four screens above and below are enough, more would only be drawn for nothing.
        windowSize={9}
        contentContainerStyle={{
          paddingTop: insets.top + space.xl,
          paddingBottom: space.xxl,
        }}
      />
      {selection ? <SelectionBar selection={selection} /> : null}
      <LibraryPicker
        open={moving !== null}
        onClose={() => setMoving(null)}
        title={t('recipes.moveTo')}
        except={moving?.libraryId}
        onPick={(target) => {
          if (moving) {
            void moveRecipes(db, [moving.id], target.id);
            setUndo({
              message: t('recipes.moved', { count: 1, library: target.name }),
              undo: () => void returnRecipes(db, [moving]),
            });
          }
          setMoving(null);
        }}
      />
      <PlanDishSheet
        dish={planning}
        onClose={() => setPlanning(null)}
        onPlanned={(entryId, date) => {
          setUndo({
            message: t('plan.planned', { title: planning?.title, day: formatDayLong(date) }),
            undo: () => shopper && void removeEntry(db, shopper, entryId),
          });
          setPlanning(null);
        }}
      />
      <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
    </View>
  );
}

interface RowProps {
  recipe: RecipeSummary;
  isArchive: boolean;
  /** From a library that cannot be changed. */
  isShared: boolean;
  isOpen: boolean;
  fact: string | undefined;
  selected: boolean | undefined;
  onToggle: (id: string) => void;
  onArchive: (recipe: RecipeSummary, value: boolean) => void;
  onMove: (recipe: RecipeSummary) => void;
  onPlan: (dish: DishToPlan) => void;
}

/** Drawn again only when something about this recipe changes, not with every letter of a search. */
const Row = memo(function Row(props: RowProps) {
  const { recipe, isArchive, isShared, isOpen, fact, selected, onToggle } = props;
  const { t } = useTranslation();
  const isSelecting = selected !== undefined;
  const plan: SwipeAction = {
    label: t('plan.add'),
    icon: 'plan',
    tone: 'positive',
    onPress: () => props.onPlan(dishOf(recipe)),
  };
  const own: SwipeAction[] = [
    { label: t('common.move'), icon: 'forward', onPress: () => props.onMove(recipe) },
    {
      label: t('recipes.archive'),
      icon: 'archive',
      tone: 'danger',
      onPress: () => props.onArchive(recipe, true),
    },
  ];
  const restore: SwipeAction = {
    label: t('recipes.restore'),
    icon: 'back',
    onPress: () => props.onArchive(recipe, false),
  };
  const isSimple = useSimpleView();
  const actions = isArchive ? [restore] : isShared ? [plan] : [plan, ...own];
  return (
    <SwipeRow actions={isSelecting || isSimple ? [] : actions}>
      <RecipeRow
        recipe={recipe}
        canBeNew={!isArchive && !isShared}
        isOpen={isOpen}
        fact={fact}
        selected={selected}
        onPress={() => (isSelecting ? onToggle(recipe.id) : router.push(`/recipe/${recipe.id}`))}
        onLongPress={() => (isSimple ? undefined : onToggle(recipe.id))}
      />
    </SwipeRow>
  );
});

function Header() {
  const { t } = useTranslation();
  const wide = useWideLayout();
  const state = useLibrary();
  const { library, filter, changeFilter, recipes, activeFilters, selection } = state;
  const isLarge = useTheme().scale > 1;
  const isSimple = useSimpleView();
  const search = useRef<InputHandle>(null);
  const switcher = useSpot('library.switcher');
  useShortcut('/', () => search.current?.focus());
  const [switching, setSwitching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const elsewhere = useCookingElsewhere();
  const isFiltered =
    activeFilters > 0 || filter.savedOnly || filter.search !== '' || filter.categoryIds.length > 0;
  return (
    <View style={styles.header}>
      {isSimple ? (
        <View style={styles.titleRow}>
          <Text variant="title" style={styles.grow}>
            {t('nav.recipes')}
          </Text>
        </View>
      ) : selection ? (
        <View style={styles.titleRow}>
          <Text variant="title" style={styles.grow} numberOfLines={1}>
            {t('recipes.selected', { count: selection.size })}
          </Text>
          <IconButton
            icon="close"
            label={t('common.cancel')}
            onPress={() => state.setSelection(null)}
          />
        </View>
      ) : (
        <View style={[styles.titleRow, isLarge && styles.wrapping]}>
          <Pressable
            ref={switcher}
            role="button"
            aria-haspopup="dialog"
            onPress={() => setSwitching(true)}
            style={[styles.switcher, isLarge && styles.wide]}
          >
            <Text variant="title" numberOfLines={1} style={styles.libraryName}>
              {library?.name ?? t(state.isArchive ? 'libraries.archived' : 'recipes.allRecipes')}
            </Text>
            <Icon name="chevronDown" size={18} color="inkMuted" />
          </Pressable>
          <Spot name="library.new">
            <Button
              kind="primary"
              icon="plus"
              label={t('recipes.new')}
              aria-haspopup="dialog"
              onPress={() => setAdding(true)}
            />
          </Spot>
          {wide ? null : (
            <IconButton
              icon="person"
              label={t('nav.settings')}
              onPress={() => router.push('/settings')}
            />
          )}
        </View>
      )}
      <Spot name="library.search" style={styles.searchRow}>
        <View style={styles.grow}>
          <Input
            ref={search}
            label={t('recipes.search')}
            hideLabel
            icon="search"
            value={filter.search}
            onChangeText={(search) => changeFilter({ search })}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            inputMode="search"
          />
        </View>
        {isSimple ? null : (
          <IconButton
            size="field"
            icon="filter"
            kind={activeFilters > 0 ? 'selected' : 'outline'}
            label={
              activeFilters > 0 ? t('filter.active', { count: activeFilters }) : t('filter.title')
            }
            caption={t('filter.title')}
            onPress={() => setFiltering(true)}
          />
        )}
      </Spot>
      <IngredientSuggestions
        onlyUsed
        text={filter.search}
        onPick={(search) => changeFilter({ search })}
      />
      {isSimple ? null : <WordSearch />}
      {state.isCorrected ? (
        <Text variant="small" color="inkMuted" role="status" style={styles.inset}>
          {t('recipes.corrected')}
        </Text>
      ) : null}
      <CategoryChips />
      {elsewhere && !isFiltered && !selection && !isSimple ? (
        <View style={styles.inset}>
          <Notice text={t('cook.elsewhere', { title: elsewhere.title })}>
            <Button
              label={t('cook.goOn')}
              onPress={() =>
                router.push({
                  pathname: '/cook/[id]',
                  params: { id: elsewhere.recipeId, version: elsewhere.versionId },
                })
              }
            />
          </Notice>
        </View>
      ) : null}
      {isFiltered || selection || isSimple ? null : <CookAgain />}
      <View style={styles.listHeader}>
        <Text variant="overline" color="inkMuted" role="heading" aria-level={2} style={styles.grow}>
          {isFiltered ? t('recipes.found', { count: recipes.length }) : t('recipes.allRecipes')}
        </Text>
        {isFiltered ? null : (
          <Text variant="small" color="inkMuted">
            {recipes.length}
          </Text>
        )}
        {recipes.length > 0 && !selection && !isSimple ? (
          <Pressable role="button" hitSlop={12} onPress={() => state.setSelection(new Set())}>
            <Reach x={12} y={12} />
            <Text variant="small">{t('recipes.select')}</Text>
          </Pressable>
        ) : null}
      </View>
      <LibrarySwitcher open={switching} onClose={() => setSwitching(false)} />
      <NewRecipeSheet open={adding} onClose={() => setAdding(false)} />
      <FilterSheet open={filtering} onClose={() => setFiltering(false)} />
    </View>
  );
}

/** Taste first, as in "something sweet", then everything else that is used. */
const chipOrder = ['flavor', 'course', 'type', 'occasion', 'cuisine', 'custom'];

function CategoryChips() {
  const { t } = useTranslation();
  const { categories, inLibrary, all, filter, changeFilter, isArchive } = useLibrary();
  const hasSaved = !isArchive && all.some((recipe) => recipe.isSaved);
  const isSimple = useSimpleView();
  const used = new Set(isSimple ? [] : inLibrary.flatMap((recipe) => recipe.categoryIds));
  const shown = categories.offered
    .filter(({ id }) => used.has(id) || filter.categoryIds.includes(id))
    .sort((a, b) => chipOrder.indexOf(a.facet) - chipOrder.indexOf(b.facet));
  if (shown.length === 0 && !hasSaved && !filter.savedOnly) return null;
  const { categoryIds, savedOnly } = filter;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipScroll}
      contentContainerStyle={styles.chips}
    >
      <Chip
        label={t('recipes.all')}
        selected={categoryIds.length === 0 && !savedOnly}
        onPress={() => changeFilter({ categoryIds: [], savedOnly: false })}
      />
      {hasSaved || savedOnly ? (
        <Chip
          label={t('recipe.saved')}
          selected={savedOnly}
          onPress={() => changeFilter({ savedOnly: !savedOnly })}
        />
      ) : null}
      {shown.map((category) => {
        const selected = categoryIds.includes(category.id);
        return (
          <Chip
            key={category.id}
            label={categories.nameOf(category)}
            selected={selected}
            onPress={() =>
              changeFilter({
                categoryIds: selected
                  ? categoryIds.filter((id) => id !== category.id)
                  : [...categoryIds, category.id],
              })
            }
          />
        );
      })}
    </ScrollView>
  );
}

/** Good dishes, the one that was cooked longest ago first. */
function CookAgain() {
  const { t } = useTranslation();
  const { inLibrary } = useLibrary();
  const favorites = inLibrary
    .filter((recipe) => recipe.lastCookedAt !== null && (recipe.rating ?? 0) >= 4)
    .sort((a, b) => a.lastCookedAt! - b.lastCookedAt!)
    .slice(0, FAVORITES);
  if (favorites.length === 0) return null;
  return (
    <View style={styles.favorites}>
      <Text variant="overline" color="inkMuted" role="heading" aria-level={2}>
        {t('recipes.cookAgain')}
      </Text>
      <View style={styles.favoriteRow}>
        {Array.from({ length: FAVORITES }, (_, i) => {
          const recipe = favorites[i];
          return recipe ? (
            <Favorite key={recipe.id} recipe={recipe} />
          ) : (
            <View key={i} style={styles.grow} />
          );
        })}
      </View>
    </View>
  );
}

function Favorite({ recipe }: { recipe: RecipeSummary }) {
  return (
    <Pressable
      role="link"
      onPress={() => router.push(`/recipe/${recipe.id}`)}
      style={styles.favorite}
    >
      <Photo
        mediaId={recipe.coverMediaId}
        size="320"
        title={recipe.title}
        letterSize={40}
        style={styles.favoritePhoto}
      />
      <Text variant="small" numberOfLines={2}>
        {recipe.title}
      </Text>
    </Pressable>
  );
}

function SelectionBar({ selection }: { selection: ReadonlySet<string> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const user = useUser();
  const household = useActiveHousehold();
  const { library, libraries, all, archived, setSelection, setUndo, isArchive } = useLibrary();
  const [action, setAction] = useState<'move' | 'copy' | 'delete' | 'sort' | 'more' | null>(null);
  const ids = [...selection];
  const chosen = [...all, ...archived].filter(({ id }) => selection.has(id));
  const writable = new Set(libraries.filter(isWritable).map(({ id }) => id));
  const ownRecipes = chosen.filter((recipe) => writable.has(recipe.libraryId));
  const own = ownRecipes.map(({ id }) => id);
  const areSaved = chosen.length > 0 && chosen.every((recipe) => recipe.isSaved);
  const disabled = ids.length === 0;
  const finish = () => {
    setAction(null);
    setSelection(null);
  };
  const readOnly = library?.kind === 'collection';
  return (
    <View style={[styles.bar, { borderTopColor: colors.line, backgroundColor: colors.bg }]}>
      {readOnly ? null : (
        <Button
          grow
          label={t('recipes.sort')}
          disabled={own.length === 0}
          onPress={() => setAction('sort')}
        />
      )}
      {readOnly ? null : (
        <Button
          grow
          label={t('common.move')}
          disabled={own.length === 0}
          onPress={() => setAction('move')}
        />
      )}
      <Button
        grow
        label={t('meal.title')}
        disabled={disabled}
        onPress={() => {
          finish();
          router.push({ pathname: '/meal', params: { recipes: ids.join() } });
        }}
      />
      <IconButton
        icon="more"
        label={t('common.more')}
        disabled={disabled}
        aria-haspopup="dialog"
        onPress={() => setAction('more')}
      />
      <Sheet
        open={action === 'more'}
        onClose={() => setAction(null)}
        title={t('recipes.selected', { count: ids.length })}
      >
        <ListRow
          icon="bookmark"
          label={t(areSaved ? 'recipe.unsave' : 'recipe.save')}
          onPress={() =>
            void (async () => {
              for (const id of ids) await saveForLater(db, user.id, id, !areSaved);
              finish();
            })()
          }
        />
        <ListRow icon="copy" label={t('recipes.copy')} onPress={() => setAction('copy')} />
        {own.length === 0 ? null : (
          <>
            <ListRow
              icon={isArchive ? 'back' : 'archive'}
              label={t(isArchive ? 'recipes.restore' : 'recipes.archive')}
              onPress={() => {
                void archiveRecipes(db, own, !isArchive);
                setUndo({
                  message: t(isArchive ? 'recipes.restoredMany' : 'recipes.archivedMany', {
                    count: own.length,
                  }),
                  undo: () => void archiveRecipes(db, own, isArchive),
                });
                finish();
              }}
            />
            <ListRow icon="trash" label={t('common.delete')} onPress={() => setAction('delete')} />
          </>
        )}
      </Sheet>
      <SortSheet
        open={action === 'sort'}
        onClose={() => setAction(null)}
        ids={own}
        onDone={finish}
      />
      <LibraryPicker
        open={action === 'move' || action === 'copy'}
        onClose={() => setAction(null)}
        title={t(action === 'copy' ? 'recipes.copyTo' : 'recipes.moveTo')}
        except={action === 'move' ? library?.id : undefined}
        onPick={(target) => {
          const author = { userId: user.id, householdId: household?.id ?? null };
          void (async () => {
            if (action === 'move') {
              await moveRecipes(db, own, target.id);
              setUndo({
                message: t('recipes.moved', { count: own.length, library: target.name }),
                undo: () => void returnRecipes(db, ownRecipes),
              });
            } else for (const id of ids) await copyRecipe(db, author, id, target.id);
            finish();
          })();
        }}
      />
      <Confirm
        open={action === 'delete'}
        onClose={() => setAction(null)}
        title={t('recipes.deleteTitle', { count: own.length })}
        text={t('recipes.deleteText')}
        action={t('common.delete')}
        onConfirm={async () => {
          await deleteRecipes(db, own);
          setUndo({
            message: t('recipes.deleted', { count: own.length }),
            undo: () => void restoreRecipes(db, own),
          });
          finish();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  grow: { flex: 1 },
  header: { gap: space.lg, paddingBottom: space.xs },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.xl,
  },
  wrapping: { flexWrap: 'wrap' },
  wide: { flexBasis: '100%' },
  switcher: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  // The serif sits high in its line, this centers it next to buttons.
  libraryName: { flexShrink: 1, paddingTop: 4, fontSize: 27 },
  inset: { marginHorizontal: space.xl },
  searchRow: { flexDirection: 'row', gap: space.sm, marginHorizontal: space.xl },
  chipScroll: { flexGrow: 0 },
  chips: { gap: space.sm, paddingHorizontal: space.xl },
  favorites: { gap: space.md, paddingHorizontal: space.xl, paddingTop: space.xs },
  favoriteRow: { flexDirection: 'row', gap: space.md },
  favorite: { flex: 1, gap: space.sm },
  favoritePhoto: { width: '100%', aspectRatio: 1, borderRadius: radius.sheet },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: space.xl,
    paddingTop: space.xs,
  },
  empty: { padding: space.xl },
  nothing: { alignItems: 'flex-start', gap: space.md, padding: space.xl },
  bar: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderTopWidth: 1,
  },
});
