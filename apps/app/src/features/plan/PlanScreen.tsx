import type { Taster } from '@kirja/contracts';
import {
  addDays,
  bySlot,
  clockOf,
  daysFrom,
  formatNumber,
  startOfWeek,
  weekdayOf,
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
import { useCookable, useIngredientFacts } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { formatDateOnly, formatDayLong } from '@/lib/format';
import { firstWeekday, useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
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
import { CopyWeekSheet } from './CopyWeekSheet';
import { DishPicker } from './DishPicker';
import { DragBoard, DragHandle, DropZone } from './drag';
import { EntrySheet } from './EntrySheet';
import { ListSheet } from './ListSheet';
import { changeEntry, planDish, removeEntry, restoreEntry } from './store';
import {
  conflictsOf,
  useMeals,
  useShopper,
  useUsualTasters,
  type Conflict,
  type PlannedMeal,
} from './use-plan';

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
  const [adding, setAdding] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'copy' | 'list' | null>(null);
  const [notCounted, setNotCounted] = useState<string[]>([]);
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const open = meals?.find(({ entry }) => entry.id === openId) ?? null;

  const conflictsFor = ({ entry, version }: PlannedMeal) =>
    conflictsOf(
      version,
      tasters,
      entry.tasterIds,
      recipes?.find((recipe) => recipe.id === entry.recipeId)?.dislikedBy ?? [],
      factsOf,
    );

  async function add(recipe: { id: string; title: string }, date: string) {
    if (!shopper) return null;
    return planDish(db, shopper, {
      date,
      slot: 'dinner',
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      tasterIds: usualTasters ?? [],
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
        if (item.kind === 'recipe') void add(item, date);
        else if (shopper) void changeEntry(db, shopper, item.id, { date });
      }}
    >
      <View style={styles.columns}>
        <View style={styles.week}>
          <Screen
            title={t('plan.title')}
            actions={
              <>
                <IconButton
                  icon="clock"
                  label={t('meal.title')}
                  onPress={() => router.push('/meal')}
                />
                <Button
                  kind="strong"
                  icon="shopping"
                  label={t('plan.toList')}
                  disabled={!shopper}
                  onPress={() => setSheet('list')}
                />
              </>
            }
          >
            <View style={styles.weekBar}>
              <IconButton
                icon="back"
                label={t('plan.previousWeek')}
                onPress={() => setChosen(addDays(week, -7))}
              />
              <Text variant="bodyBold" style={styles.range} aria-live="polite">
                {t('plan.range', { from: formatDateOnly(week), to: formatDateOnly(end) })}
              </Text>
              <IconButton
                icon="forward"
                label={t('plan.nextWeek')}
                onPress={() => setChosen(addDays(week, 7))}
              />
              {week === thisWeek ? null : (
                <Button label={t('plan.today')} onPress={() => setChosen(null)} />
              )}
              <IconButton icon="copy" label={t('plan.copyWeek')} onPress={() => setSheet('copy')} />
            </View>
            {cooking ? (
              <Notice text={t('meal.running', { time: clockOf(cooking.readyAt) })}>
                <Button label={t('meal.open')} onPress={() => router.push('/meal')} />
              </Notice>
            ) : null}
            {notCounted.length > 0 ? (
              <Notice text={t('plan.notCounted', { titles: notCounted.join(', ') })}>
                <Button label={t('common.ok')} onPress={() => setNotCounted([])} />
              </Notice>
            ) : null}
            <View>
              {daysFrom(week, 7).map((date) => (
                <Day
                  key={date}
                  date={date}
                  today={today}
                  meals={(meals ?? []).filter(({ entry }) => entry.date === date)}
                  tasters={tasters}
                  conflictsFor={conflictsFor}
                  canDrag={split}
                  onAdd={() => setAdding(date)}
                  onOpen={(meal) => setOpenId(meal.entry.id)}
                  onRemove={remove}
                />
              ))}
            </View>
          </Screen>
        </View>
        {split ? (
          <View style={[styles.side, { borderLeftColor: colors.line }]}>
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
                onPick={(recipe) => router.push(`/recipe/${recipe.id}`)}
                before={(recipe) => (
                  <DragHandle item={{ kind: 'recipe', id: recipe.id, title: recipe.title }} />
                )}
              />
            </ScrollView>
          </View>
        ) : null}
      </View>
      <Sheet
        open={adding !== null}
        onClose={() => setAdding(null)}
        title={adding ? t('plan.addTo', { day: formatDayLong(adding) }) : ''}
      >
        {adding ? (
          <DishPicker
            recipes={recipes ?? []}
            onPick={(recipe) => {
              setAdding(null);
              void add(recipe, adding).then(setOpenId);
            }}
          />
        ) : null}
      </Sheet>
      <EntrySheet
        meal={open}
        conflicts={open ? conflictsFor(open) : []}
        onClose={() => setOpenId(null)}
        onRemove={() => open && remove(open)}
      />
      <CopyWeekSheet open={sheet === 'copy'} onClose={() => setSheet(null)} week={week} />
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
      <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
    </DragBoard>
  );
}

interface DayProps {
  date: string;
  today: string;
  meals: readonly PlannedMeal[];
  tasters: readonly Taster[];
  conflictsFor: (meal: PlannedMeal) => Conflict[];
  canDrag: boolean;
  onAdd: () => void;
  onOpen: (meal: PlannedMeal) => void;
  onRemove: (meal: PlannedMeal) => void;
}

const isWeekend = (date: string) => weekdayOf(date) === 0 || weekdayOf(date) === 6;

function Day({ date, today, meals, tasters, conflictsFor, canDrag, ...on }: DayProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = formatDayLong(date);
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
        {isWeekend(date) && date >= today ? (
          <Button
            kind="quiet"
            label={t('plan.leftover')}
            onPress={() => router.push({ pathname: '/plan/leftovers', params: { date } })}
          />
        ) : null}
        {date >= today && meals.some(({ version }) => version !== null) ? (
          <IconButton
            kind="quiet"
            icon="clock"
            label={`${t('meal.title')}, ${label}`}
            onPress={() => router.push({ pathname: '/meal', params: { date } })}
          />
        ) : null}
        <IconButton
          kind="quiet"
          icon="plus"
          label={t('plan.addTo', { day: label })}
          onPress={on.onAdd}
        />
      </View>
      {[...meals]
        .sort((a, b) => bySlot(a.entry, b.entry))
        .map((meal) => (
          <SwipeRow
            key={meal.entry.id}
            actions={[
              {
                label: t('common.remove'),
                icon: 'trash',
                tone: 'accent',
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
              canDrag={canDrag}
              onPress={() => on.onOpen(meal)}
            />
          </SwipeRow>
        ))}
    </DropZone>
  );
}

function Meal({
  meal: { entry, version, coverMediaId, isListed },
  names,
  conflicts,
  canDrag,
  onPress,
}: {
  meal: PlannedMeal;
  names: readonly string[];
  conflicts: readonly Conflict[];
  canDrag: boolean;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const title = version?.title ?? entry.recipeTitle;
  return (
    <View style={styles.mealRow}>
      {canDrag ? <DragHandle key={entry.id} item={{ kind: 'entry', id: entry.id, title }} /> : null}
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
          <Conflicts conflicts={conflicts} />
        </View>
        {isListed ? (
          <View role="img" aria-label={t('plan.listed')}>
            <Icon name="shopping" size={18} color="inkMuted" />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

/** One line per person the dish does not suit. */
export function Conflicts({ conflicts }: { conflicts: readonly Conflict[] }) {
  const { t } = useTranslation();
  return conflicts.map(({ tasterId, name, disliked, ingredients }) => (
    <View key={tasterId} style={styles.conflict}>
      <Icon name="warning" size={14} color="warning" />
      <Text variant="meta" style={styles.grow}>
        {ingredients.length > 0
          ? t('plan.conflict', { name, ingredients: ingredients.join(', ') })
          : disliked
            ? t('plan.dislikes', { name })
            : name}
      </Text>
    </View>
  ));
}

const styles = StyleSheet.create({
  columns: { flex: 1, flexDirection: 'row' },
  week: { flex: 1 },
  side: { width: 360, borderLeftWidth: 1 },
  grow: { flex: 1 },
  weekBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  range: { flex: 1, textAlign: 'center' },
  day: { borderTopWidth: 1, paddingBottom: space.sm, minHeight: 60 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  mealRow: { flexDirection: 'row', alignItems: 'center' },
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
  conflict: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
