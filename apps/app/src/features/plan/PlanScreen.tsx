import type { Taster } from '@kirja/contracts';
import {
  addDays,
  bySlot,
  clockOf,
  daysFrom,
  formatNumber,
  ingredientLines,
  startOfWeek,
  sumCosts,
  takenBy,
  totalsOf,
  type MealSlot,
  type RecipeSummary,
} from '@kirja/core';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTasters } from '@/features/household/use-household';
import { SwipeRow } from '@/features/library/SwipeRow';
import { useMeal } from '@/features/meal/use-meal';
import { Photo } from '@/features/photos/Photo';
import { round } from '@/features/recipes/servings';
import { AheadHint } from '@/features/reminders/AheadHint';
import { useCookable, useIngredientFacts } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { useMoney } from '@/features/totals/use-money';
import { addPlanToList, takePlanFromList } from '@/features/shopping/store';
import { formatDayLong, formatMoney, formatWeekday } from '@/lib/format';
import { firstWeekday, useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
  Spot,
  Button,
  Icon,
  IconButton,
  Notice,
  Screen,
  Sheet,
  Tag,
  Text,
  UndoBar,
  useSplitLayout,
  type Undo,
} from '@/ui';
import { CalendarSheet } from './CalendarSheet';
import { Conflicts } from './Conflicts';
import { CopyWeekSheet } from './CopyWeekSheet';
import { WeekTitle } from './DayPicker';
import { DishPicker } from './DishPicker';
import { DragBoard, DragHandle, DropZone } from './drag';
import { EntrySheet } from './EntrySheet';
import { ListSheet } from './ListSheet';
import { energyOfDay, type DayEnergy } from './day-energy';
import { NutrientHint } from './NutrientHint';
import { SendWeek } from './SendWeek';
import { SlotField } from './PlanDishSheet';
import { PlanMenu } from './PlanMenu';
import { changeEntry, planDish, removeEntry, repeatEntry, restoreEntry } from './store';
import {
  conflictsOf,
  useCatalog,
  useMeals,
  useShopper,
  useUsualTasters,
  useWishes,
  type Conflict,
  type PlannedMeal,
} from './use-plan';
import type { Wish } from './wishes';

/** One week of dishes. On wide screens recipes are next to it and can be dragged onto a day. */
export function PlanScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useApp();
  const split = useSplitLayout();
  const today = useToday();
  const thisWeek = startOfWeek(today, firstWeekday());
  const [chosen, setChosen] = useState<string | null>(null);
  const week = chosen ?? thisWeek;
  const end = addDays(week, 6);
  const shopper = useShopper();
  const cooking = useMeal();
  const usualTasters = useUsualTasters();
  const meals = useMeals(week, end);
  const recipes = useCookable();
  const tasters = useTasters(shopper?.householdId ?? '') ?? [];
  const factsOf = useIngredientFacts();
  const catalog = useCatalog();
  const wishes = useWishes() ?? [];
  const [adding, setAdding] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'menu' | 'copy' | 'list' | 'calendar' | 'send' | null>(null);
  const [notCounted, setNotCounted] = useState<string[]>([]);
  const [undo, setUndo] = useState<Undo | null>(null);
  const money = useMoney();
  const clearUndo = useCallback(() => setUndo(null), []);
  const open = meals?.find(({ entry }) => entry.id === openId) ?? null;
  // What is over in the current week makes room for today.
  const days = daysFrom(week, 7);
  const past = week === thisWeek ? days.filter((date) => date < today) : [];
  const [openPast, setOpenPast] = useState<string | null>(null);
  const showsPast = openPast === week;

  const conflictsFor = ({ entry, version }: PlannedMeal) =>
    conflictsOf(
      version,
      tasters,
      entry.tasterIds,
      recipes?.find((recipe) => recipe.id === entry.recipeId)?.dislikedBy ?? [],
      factsOf,
    );

  function costOf({ entry, version }: PlannedMeal) {
    if (!version || !catalog || entry.isLeftoverMeal) return null;
    const factor = entry.servings / version.servings;
    return totalsOf(ingredientLines(version), factor, catalog, undefined, money).price;
  }
  function priceText(value: number, currency: string, isComplete: boolean) {
    const text = formatMoney(value, currency);
    return isComplete ? text : t('totals.atLeast', { price: text });
  }

  /** Of all servings, null as long as nothing of it has a price. */
  function priceFor(meal: PlannedMeal) {
    const price = costOf(meal);
    if (!price || price.counted === 0 || price.currency === null) return null;
    return priceText(price.value, price.currency, price.missing.length === 0);
  }

  /** Of one serving of everything on that day, leftovers included, because they are eaten too. */
  const energyFor = (date: string) =>
    catalog
      ? energyOfDay(
          (meals ?? []).filter(({ entry }) => entry.date === date),
          tasters,
          catalog,
        )
      : null;

  /** Of everything that is cooked this week. Leftovers were paid for with their dish. */
  const cooked = (meals ?? []).filter(({ entry }) => !entry.isLeftoverMeal);
  const cost = sumCosts(cooked.map(costOf));

  async function add(
    recipe: { id: string; title: string },
    date: string,
    slot: MealSlot = 'dinner',
  ) {
    if (!shopper) return null;
    return planDish(db, shopper, {
      date,
      slot,
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      tasterIds: usualTasters ?? [],
    });
  }

  /** Said after a drop, where no form could tell. Null when the meal was free. */
  function doubled(date: string, slot: MealSlot, except?: string) {
    const entries = (meals ?? []).map(({ entry }) => entry);
    const titles = takenBy(entries, [date], slot, except).map((entry) => entry.recipeTitle);
    return titles.length > 0
      ? t('plan.alsoOnDay', { day: formatDayLong(date), titles: titles.join(', ') })
      : null;
  }

  async function drop(recipe: { id: string; title: string }, date: string) {
    const message = doubled(date, 'dinner');
    const id = await add(recipe, date);
    if (id && message) {
      setUndo({ message, undo: () => shopper && void removeEntry(db, shopper, id) });
    }
  }

  const show = (date: string) => setChosen(startOfWeek(date, firstWeekday()));

  /** Moves a dish and goes along to its new week. */
  function move({ entry }: PlannedMeal, date: string, slot: MealSlot) {
    if (!shopper || (date === entry.date && slot === entry.slot)) return;
    const before = { date: entry.date, slot: entry.slot };
    void changeEntry(db, shopper, entry.id, { date, slot });
    show(date);
    setUndo({
      message:
        doubled(date, slot, entry.id) ??
        t('plan.moved', { title: entry.recipeTitle, day: formatDayLong(date) }),
      undo: () => {
        void changeEntry(db, shopper, entry.id, before);
        show(before.date);
      },
    });
  }

  async function repeat({ entry }: PlannedMeal, dates: readonly string[], slot: MealSlot) {
    if (!shopper) return;
    const ids = await repeatEntry(db, shopper, entry, dates, slot);
    setUndo({
      message: t('plan.repeated', { title: entry.recipeTitle, count: dates.length }),
      undo: () => {
        for (const id of ids) void removeEntry(db, shopper, id);
      },
    });
  }

  /** Puts what a dish needs on the shopping list, or takes it off again. */
  async function toggleList({ entry, isListed }: PlannedMeal) {
    if (!shopper) return;
    const put = () => addPlanToList(db, shopper, [entry.id]);
    const take = () => takePlanFromList(db, shopper, [entry.id]);
    const unknown = isListed ? await take() : await put();
    if (unknown && unknown.length > 0) return setNotCounted(unknown);
    setUndo({
      message: t(isListed ? 'plan.offList' : 'plan.onList', { title: entry.recipeTitle }),
      undo: () => void (isListed ? put() : take()),
    });
  }

  function remove({ entry, isListed }: PlannedMeal) {
    if (!shopper) return;
    setOpenId(null);
    void removeEntry(db, shopper, entry.id);
    setUndo({
      message: t('plan.removed', { title: entry.recipeTitle }),
      undo: () => void restoreEntry(db, shopper, entry.id, isListed),
    });
  }

  return (
    <DragBoard
      onDrop={(item, date) => {
        if (item.kind === 'recipe') void drop(item, date);
        else {
          const meal = meals?.find(({ entry }) => entry.id === item.id);
          if (meal) move(meal, date, meal.entry.slot);
        }
      }}
    >
      <View style={styles.columns}>
        <View style={styles.week}>
          <Screen
            title={t('plan.title')}
            actions={
              <>
                <Spot name="plan.more">
                  <IconButton
                    icon="more"
                    label={t('common.more')}
                    aria-haspopup="dialog"
                    onPress={() => setSheet('menu')}
                  />
                </Spot>
                <Spot name="plan.list">
                  <Button
                    kind="primary"
                    icon="shopping"
                    label={t('plan.toList')}
                    disabled={!shopper}
                    onPress={() => setSheet('list')}
                  />
                </Spot>
              </>
            }
          >
            <View style={styles.weekBar}>
              <IconButton
                icon="back"
                label={t('plan.previousWeek')}
                caption={t('common.previous')}
                onPress={() => setChosen(addDays(week, -7))}
              />
              <WeekTitle week={week} />
              <IconButton
                icon="forward"
                label={t('plan.nextWeek')}
                caption={t('common.next')}
                onPress={() => setChosen(addDays(week, 7))}
              />
              {week === thisWeek ? null : (
                <Button label={t('plan.today')} onPress={() => setChosen(null)} />
              )}
            </View>
            {cost ? (
              <Text variant="small" color="inkMuted">
                {t('plan.weekCost', {
                  price: priceText(cost.value, cost.currency, cost.isComplete),
                })}
              </Text>
            ) : null}
            <AheadHint />
            <NutrientHint />
            {cooking ? (
              <Notice text={t('meal.running', { time: clockOf(cooking.readyAt) })}>
                <Button label={t('meal.open')} onPress={() => router.push('/meal')} />
              </Notice>
            ) : null}
            <View>
              {past.length > 0 ? (
                <PastDays
                  dates={past}
                  dishes={(meals ?? []).filter(({ entry }) => entry.date < today).length}
                  isOpen={showsPast}
                  onPress={() => setOpenPast(showsPast ? null : week)}
                />
              ) : null}
              {(showsPast ? days : days.slice(past.length)).map((date) => (
                <Day
                  key={date}
                  isFirst={date === days[past.length]}
                  date={date}
                  today={today}
                  meals={(meals ?? []).filter(({ entry }) => entry.date === date)}
                  tasters={tasters}
                  conflictsFor={conflictsFor}
                  priceFor={priceFor}
                  energy={energyFor(date)}
                  canDrag={split}
                  onAdd={() => setAdding(date)}
                  onOpen={(meal) => setOpenId(meal.entry.id)}
                  onRemove={remove}
                  onToggleList={(meal) => void toggleList(meal)}
                />
              ))}
            </View>
          </Screen>
        </View>
        {split ? (
          <Spot name="plan.drag" style={[styles.side, { borderLeftColor: colors.line }]}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                gap: space.lg,
                paddingTop: insets.top + space.xl,
                paddingHorizontal: space.xl,
                paddingBottom: space.xxl,
              }}
            >
              <Text variant="heading" role="heading" aria-level={2}>
                {t('plan.recipes')}
              </Text>
              <DishPicker
                recipes={recipes ?? []}
                wishes={wishes}
                onPick={(recipe) => router.push(`/recipe/${recipe.id}`)}
                before={(recipe) => (
                  <DragHandle item={{ kind: 'recipe', id: recipe.id, title: recipe.title }} />
                )}
              />
            </ScrollView>
          </Spot>
        ) : null}
      </View>
      <Sheet
        open={adding !== null}
        onClose={() => setAdding(null)}
        title={adding ? t('plan.addTo', { day: formatDayLong(adding) }) : ''}
      >
        {adding ? (
          <AddDish
            date={adding}
            recipes={recipes ?? []}
            wishes={wishes}
            onPick={(recipe, slot) => {
              setAdding(null);
              void add(recipe, adding, slot).then(setOpenId);
            }}
          />
        ) : null}
      </Sheet>
      <EntrySheet
        meal={open}
        conflicts={open ? conflictsFor(open) : []}
        onClose={() => setOpenId(null)}
        onRemove={() => open && remove(open)}
        onToggleList={() => open && void toggleList(open)}
        onMove={(date, slot) => {
          setOpenId(null);
          if (open) move(open, date, slot);
        }}
        onRepeat={(dates, slot) => {
          setOpenId(null);
          if (open) void repeat(open, dates, slot);
        }}
      />
      <PlanMenu
        open={sheet === 'menu'}
        onClose={() => setSheet(null)}
        date={week > today ? week : today}
        canSend={(meals ?? []).length > 0}
        onChoose={setSheet}
      />
      <CalendarSheet open={sheet === 'calendar'} onClose={() => setSheet(null)} />
      <SendWeek
        open={sheet === 'send'}
        onClose={() => setSheet(null)}
        week={week}
        meals={meals ?? []}
      />
      <CopyWeekSheet
        open={sheet === 'copy'}
        onClose={() => setSheet(null)}
        week={week}
        onCopied={(ids) =>
          setUndo({
            message: t('plan.copied', { count: ids.length }),
            undo: () => {
              for (const id of ids) void (shopper && removeEntry(db, shopper, id));
            },
          })
        }
      />
      <ListSheet
        open={sheet === 'list'}
        onClose={() => setSheet(null)}
        from={week > today ? week : today}
        onDone={(unknown) => {
          setSheet(null);
          setNotCounted(unknown);
          if (unknown.length === 0) router.navigate('/shopping');
        }}
      />
      <Sheet
        open={notCounted.length > 0}
        onClose={() => setNotCounted([])}
        title={t('plan.notCountedTitle')}
      >
        <View style={styles.adding}>
          <Text>{t('plan.notCounted', { titles: notCounted.join(', ') })}</Text>
          <Button
            size="large"
            kind="primary"
            label={t('common.ok')}
            onPress={() => setNotCounted([])}
          />
        </View>
      </Sheet>
      <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
    </DragBoard>
  );
}

/** The days of this week that are over, in one row. */
function PastDays({
  dates,
  dishes,
  isOpen,
  onPress,
}: {
  dates: readonly string[];
  dishes: number;
  isOpen: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const [from, to] = [formatWeekday(dates[0]!), formatWeekday(dates.at(-1)!)];
  return (
    <Pressable
      role="button"
      aria-expanded={isOpen}
      onPress={onPress}
      style={({ pressed }) => [styles.past, pressed && styles.pressed]}
    >
      <Icon name={isOpen ? 'chevronDown' : 'forward'} size={18} color="inkMuted" />
      <Text color="inkMuted" style={styles.grow}>
        {dates.length === 1 ? from : t('plan.range', { from, to })}
      </Text>
      <Text variant="small" color="inkMuted">
        {dishes > 0 ? t('plan.dishes', { count: dishes }) : t('plan.empty')}
      </Text>
    </Pressable>
  );
}

/** Which meal, then which recipe. */
function AddDish({
  date,
  recipes,
  wishes,
  onPick,
}: {
  date: string;
  recipes: readonly RecipeSummary[];
  wishes: readonly Wish[];
  onPick: (recipe: RecipeSummary, slot: MealSlot) => void;
}) {
  const [slot, setSlot] = useState<MealSlot>('dinner');
  return (
    <View style={styles.adding}>
      <SlotField dates={[date]} value={slot} onChange={setSlot} />
      <DishPicker recipes={recipes} wishes={wishes} onPick={(recipe) => onPick(recipe, slot)} />
    </View>
  );
}

interface DayProps {
  isFirst: boolean;
  date: string;
  today: string;
  meals: readonly PlannedMeal[];
  tasters: readonly Taster[];
  conflictsFor: (meal: PlannedMeal) => Conflict[];
  priceFor: (meal: PlannedMeal) => string | null;
  energy: DayEnergy | null;
  canDrag: boolean;
  onAdd: () => void;
  onOpen: (meal: PlannedMeal) => void;
  onRemove: (meal: PlannedMeal) => void;
  onToggleList: (meal: PlannedMeal) => void;
}

function Day({
  isFirst,
  date,
  today,
  meals,
  tasters,
  conflictsFor,
  priceFor,
  energy,
  canDrag,
  ...on
}: DayProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = formatDayLong(date);
  const add = (
    <IconButton
      kind="quiet"
      icon="plus"
      label={t('plan.addTo', { day: label })}
      caption={t('common.add')}
      onPress={on.onAdd}
    />
  );
  return (
    <DropZone id={date} style={{ ...styles.day, borderTopColor: colors.line }}>
      <View style={styles.dayHead}>
        <Text
          variant="bodyBold"
          color={date === today ? 'accent' : date < today ? 'inkMuted' : 'ink'}
          role="heading"
          aria-level={2}
          style={styles.grow}
        >
          {label}
        </Text>
        {date >= today && meals.some(({ version }) => version !== null) ? (
          <IconButton
            kind="quiet"
            icon="clock"
            label={`${t('meal.title')}, ${label}`}
            caption={t('meal.title')}
            onPress={() => router.push({ pathname: '/meal', params: { date } })}
          />
        ) : null}
        {isFirst ? <Spot name="plan.add">{add}</Spot> : add}
      </View>
      {energy ? <Energy {...energy} /> : null}
      {[...meals]
        .sort((a, b) => bySlot(a.entry, b.entry))
        .map((meal) => (
          <SwipeRow
            key={meal.entry.id}
            actions={[
              {
                label: t('common.remove'),
                icon: 'trash',
                tone: 'danger',
                onPress: () => on.onRemove(meal),
              },
            ]}
          >
            <Meal
              meal={meal}
              names={tasters
                .filter((taster) => meal.entry.tasterIds.includes(taster.id))
                .map((taster) => taster.name)}
              conflicts={conflictsFor(meal)}
              price={priceFor(meal)}
              canDrag={canDrag}
              onPress={() => on.onOpen(meal)}
              onToggleList={() => on.onToggleList(meal)}
            />
          </SwipeRow>
        ))}
    </DropZone>
  );
}

/** A plain number without a goal next to it. */
function Energy({ people, isComplete }: DayEnergy) {
  const { t, i18n } = useTranslation();
  const amount = (kcal: number) => {
    const text = formatNumber(Math.round(kcal / 10) * 10, i18n.language, false);
    return t(isComplete ? 'plan.kcal' : 'plan.kcalAtLeast', { kcal: text });
  };
  const [first] = people;
  return (
    <Text variant="meta" color="inkMuted" style={styles.energy}>
      {people.length === 1 && first
        ? t('plan.kcalPerPerson', { amount: amount(first.kcal) })
        : people.map(({ name, kcal }) => `${name} ${amount(kcal)}`).join(', ')}
    </Text>
  );
}

function Meal({
  meal: { entry, version, coverMediaId, isListed },
  names,
  conflicts,
  price,
  canDrag,
  onPress,
  onToggleList,
}: {
  meal: PlannedMeal;
  names: readonly string[];
  conflicts: readonly Conflict[];
  price: string | null;
  canDrag: boolean;
  onPress: () => void;
  onToggleList: () => void;
}) {
  const { t, i18n } = useTranslation();
  const title = version?.title ?? entry.recipeTitle;
  return (
    <View>
      <View style={styles.mealRow}>
        {canDrag ? (
          <DragHandle key={entry.id} item={{ kind: 'entry', id: entry.id, title }} />
        ) : null}
        <Pressable
          role="button"
          onPress={onPress}
          style={({ pressed }) => [styles.meal, pressed && styles.pressed]}
        >
          <Photo
            mediaId={coverMediaId}
            size="320"
            title={title}
            letterSize={20}
            style={styles.photo}
          />
          <View style={styles.mealText}>
            <View style={styles.titleRow}>
              <Text variant="listTitle" numberOfLines={2} style={styles.title}>
                {title}
              </Text>
              {entry.isLeftoverMeal ? <Tag kind="quiet" label={t('plan.leftover')} /> : null}
            </View>
            <View style={styles.meta}>
              <Text variant="meta" color="inkMuted">
                {t(`plan.slots.${entry.slot}`)}
              </Text>
              <Text variant="meta" color="inkMuted">
                {t('recipe.servings', {
                  count: Math.ceil(entry.servings),
                  amount: formatNumber(round(entry.servings), i18n.language, true),
                })}
              </Text>
              {price ? (
                <Text variant="meta" color="inkMuted">
                  {price}
                </Text>
              ) : null}
              {names.length > 0 ? (
                <Text variant="meta" color="inkMuted">
                  {names.join(', ')}
                </Text>
              ) : null}
            </View>
            {entry.note ? (
              <Text variant="meta" color="inkMuted" numberOfLines={2}>
                {entry.note}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <IconButton
          kind={isListed ? 'selected' : 'outline'}
          icon="shopping"
          label={t(isListed ? 'plan.takeOff' : 'plan.putOn', { title })}
          caption={t('nav.shopping')}
          aria-pressed={isListed}
          disabled={!isListed && !version}
          onPress={onToggleList}
        />
      </View>
      <Conflicts conflicts={conflicts} />
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flex: 1, flexDirection: 'row' },
  week: { flex: 1 },
  side: { width: 360, borderLeftWidth: 1 },
  grow: { flex: 1 },
  weekBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  past: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  adding: { gap: space.lg },
  day: { borderTopWidth: 1, paddingBottom: space.sm, minHeight: 60 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  energy: { paddingBottom: space.xs },
  mealRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  meal: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  pressed: { opacity: 0.6 },
  photo: { width: 48, height: 48, borderRadius: radius.control },
  mealText: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  title: { flexShrink: 1 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: 2 },
});
