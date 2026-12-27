import type { Menu } from '@kirja/contracts';
import {
  addDays,
  clockOf,
  dayOf,
  earliestReady,
  mealSlots,
  momentOf,
  schedule,
  type MealSlot,
} from '@kirja/core';
import { isNull } from 'drizzle-orm';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { DayField } from '@/features/plan/DayPicker';
import { DishPicker } from '@/features/plan/DishPicker';
import { ServingsStepper } from '@/features/plan/PlanDishSheet';
import { loadPlan } from '@/features/plan/store';
import { useShopper } from '@/features/plan/use-plan';
import { useCookable } from '@/features/recipes/use-recipe';
import { useUser } from '@/features/session/AppProvider';
import { dishColor } from '@/features/timers/colors';
import { askForNotifications } from '@/features/timers/notify';
import { platform } from '@/lib/platform';
import { useNow } from '@/lib/use-now';
import { useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  Spot,
  BackButton,
  Button,
  IconButton,
  ListRow,
  Notice,
  Screen,
  Section,
  Sheet,
  Text,
  TimeField,
} from '@/ui';
import { loadMealDishes, type DishDraft } from './dishes';
import { changeMeal, mealStore, type Meal } from './store';
import { useKitchen } from './use-meal';
import { plansOf } from './view';

const MINUTE = 60_000;
const usualTimes: Partial<Record<MealSlot, string>> = {
  breakfast: '09:00',
  lunch: '12:30',
  snack: '15:30',
};
const USUAL = '19:00';

export interface MealRequest {
  /** Dishes to add, for example from a selection in the library. */
  recipeIds: string[];
  variantId: string | null;
  servings: number | null;
  /** A day of the plan whose dishes are cooked. */
  date: string | null;
}

/** The dishes of a day that belong together: the meal with the most of them, the later one. */
async function plannedMeal(orm: Parameters<typeof loadPlan>[0], householdId: string, date: string) {
  const entries = await loadPlan(orm, householdId, date, date);
  let best: { slot: MealSlot; entries: typeof entries } = { slot: 'dinner', entries: [] };
  for (const slot of mealSlots) {
    const own = entries.filter((entry) => entry.slot === slot);
    if (own.length > 0 && own.length >= best.entries.length) best = { slot, entries: own };
  }
  return best;
}

/** Reads what was asked for, then shows the form with it. */
export function MealForm({ meal, request }: { meal: Meal | null; request: MealRequest }) {
  const shopper = useShopper();
  const { recipeIds, date } = request;
  const planned = useLive(['plannedMeal', shopper?.householdId, date], async (orm) =>
    shopper && date ? plannedMeal(orm, shopper.householdId, date) : null,
  );
  const recipes = useCookable();
  if (planned === undefined || !recipes || !shopper) return null;
  const wanted = [
    ...(planned?.entries ?? []).map((entry): DishDraft => ({
      id: entry.id,
      recipeId: entry.recipeId,
      variantId: entry.variantId,
      versionId: entry.versionId,
      title: entry.recipeTitle,
      servings: entry.servings,
    })),
    ...recipeIds.map((id): DishDraft => ({
      id: platform.newId(),
      recipeId: id,
      variantId: request.variantId,
      versionId: null,
      title: recipes.find((recipe) => recipe.id === id)?.title ?? '',
      servings: request.servings,
    })),
  ];
  return (
    <Form
      meal={meal}
      wanted={wanted}
      day={date}
      time={planned && planned.entries.length > 0 ? (usualTimes[planned.slot] ?? USUAL) : null}
    />
  );
}

interface FormProps {
  meal: Meal | null;
  wanted: DishDraft[];
  day: string | null;
  time: string | null;
}

function Form({ meal, wanted, day, time: wantedTime }: FormProps) {
  const { t, i18n } = useTranslation();
  const store = mealStore(useUser().id);
  const kitchen = useKitchen();
  const today = useToday();
  const now = useNow(MINUTE);
  const recipes = useCookable() ?? [];
  const menus = useLive(['menus'], (orm) =>
    orm.select().from(tables.menus).where(isNull(tables.menus.deletedAt)),
  ) as Menu[] | undefined;
  const [drafts, setDrafts] = useState<DishDraft[]>(() => {
    const kept = meal?.dishes ?? [];
    const known = new Set(kept.map((dish) => dish.recipeId));
    return [...kept, ...wanted.filter((dish) => !known.has(dish.recipeId))];
  });
  const [date, setDate] = useState(() =>
    meal ? dayOf(meal.readyAt) : day && day >= today ? day : today,
  );
  const [time, setTime] = useState(() => (meal ? clockOf(meal.readyAt) : (wantedTime ?? USUAL)));
  const [adding, setAdding] = useState(false);
  const { language } = i18n;
  const key = drafts.map((d) => [d.id, d.variantId, d.versionId, d.servings].join()).join(';');
  const loaded = useLive(['mealDishes', key, language], (orm) =>
    loadMealDishes(orm, drafts, language),
  );
  const dishes = (loaded ?? []).map((dish) => ({
    ...dish,
    changes: meal?.dishes.find((old) => old.id === dish.id)?.changes ?? {},
  }));

  const readyAt = momentOf(date, time);
  const plans = plansOf(dishes);
  const fresh = Object.keys(meal?.marks ?? {}).length === 0;
  const preview = fresh && dishes.length > 0 ? schedule(plans, { ...kitchen, readyAt, now }) : null;
  const earliest = dishes.length > 0 ? earliestReady(plans, { ...kitchen, now }) : null;
  const isLate = preview !== null && preview.readyAt - readyAt >= MINUTE;
  const begin = preview?.slots[0]?.start;

  function save(at: number) {
    if (meal) {
      store.update(meal.id, changeMeal(meal, dishes, at));
    } else {
      for (const old of store.list()) store.remove(old.id);
      store.add({
        id: platform.newId(),
        readyAt: at,
        dishes,
        marks: {},
        pins: {},
        pausedAt: null,
      });
    }
    void askForNotifications();
    router.replace('/meal');
  }

  function takeMenu(menu: Menu) {
    setDrafts(
      menu.courses.map(({ recipeId, variantId }) => ({
        id: platform.newId(),
        recipeId,
        variantId,
        versionId: null,
        title: '',
        servings: null,
      })),
    );
    setTime(menu.serveAt);
    // Tonight if there is still time, else tomorrow.
    if (momentOf(today, menu.serveAt) < now) setDate(addDays(today, 1));
  }
  const nameOf = (menu: Menu) =>
    (menu.texts[language] ?? menu.texts.en ?? Object.values(menu.texts)[0])?.title ?? '';

  return (
    <Screen title={t('meal.title')} before={<BackButton />}>
      <Spot name="meal.dishes">
        <Section
          title={t('meal.dishes')}
          action={<Button icon="plus" label={t('meal.addDish')} onPress={() => setAdding(true)} />}
        >
          {drafts.length === 0 ? <Text color="inkMuted">{t('meal.noDishes')}</Text> : null}
          <View>
            {dishes.map((dish, index) => (
              <DishRow
                key={dish.id}
                color={index}
                title={dish.title}
                servings={dish.servings}
                onServings={(servings) =>
                  setDrafts((current) =>
                    current.map((draft) => (draft.id === dish.id ? { ...draft, servings } : draft)),
                  )
                }
                onRemove={() =>
                  setDrafts((current) => current.filter((draft) => draft.id !== dish.id))
                }
              />
            ))}
          </View>
        </Section>
      </Spot>
      {drafts.length === 0 && menus && menus.length > 0 ? (
        <Section title={t('meal.menus')}>
          <View>
            {[...menus]
              .sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
              .map((menu) => (
                <ListRow
                  key={menu.id}
                  icon="recipes"
                  label={nameOf(menu)}
                  value={menu.serveAt}
                  onPress={() => takeMenu(menu)}
                />
              ))}
          </View>
        </Section>
      ) : null}
      <DayField label={t('plan.day')} value={date} onChange={setDate} />
      <Spot name="meal.ready">
        <TimeField
          label={t('meal.readyAt')}
          value={time}
          onChange={setTime}
          earlierLabel={t('meal.earlier')}
          laterLabel={t('meal.later')}
        />
      </Spot>
      {isLate ? <Notice text={t('meal.tooLate', { time: clockOf(preview.readyAt) })} /> : null}
      <View style={styles.end}>
        <Text color="inkMuted" style={styles.grow}>
          {begin === undefined || isLate ? '' : t('meal.begin', { time: clockOf(begin) })}
        </Text>
        {fresh && earliest !== null ? (
          <Button size="large" label={t('meal.now')} onPress={() => save(earliest)} />
        ) : null}
        <Button
          size="large"
          kind="primary"
          label={meal ? t('common.save') : t('meal.create')}
          disabled={dishes.length === 0}
          onPress={() => save(readyAt)}
        />
      </View>
      <Sheet open={adding} onClose={() => setAdding(false)} title={t('meal.addDish')}>
        <DishPicker
          recipes={recipes.filter(({ id }) => !drafts.some((draft) => draft.recipeId === id))}
          onPick={({ id, title }) => {
            setAdding(false);
            setDrafts((current) => [
              ...current,
              {
                id: platform.newId(),
                recipeId: id,
                variantId: null,
                versionId: null,
                title,
                servings: null,
              },
            ]);
          }}
        />
      </Sheet>
    </Screen>
  );
}

interface DishRowProps {
  color: number;
  title: string;
  servings: number;
  onServings: (servings: number) => void;
  onRemove: () => void;
}

function DishRow({ color, title, servings, onServings, onRemove }: DishRowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.dish, { borderBottomColor: colors.rowLine }]}>
      <View style={[styles.dot, { backgroundColor: dishColor(color) }]} />
      <Text variant="listTitle" style={styles.title}>
        {title}
      </Text>
      <View style={styles.controls}>
        <ServingsStepper value={servings} onChange={onServings} />
        <IconButton
          kind="quiet"
          icon="trash"
          label={`${t('common.remove')} ${title}`}
          caption={t('common.remove')}
          onPress={onRemove}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  dish: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { flex: 1, minWidth: 140 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: 'auto' },
  end: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
