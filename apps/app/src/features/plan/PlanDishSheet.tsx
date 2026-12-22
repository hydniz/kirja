import { formatNumber, mealSlots, type MealSlot, type RecipeSummary } from '@kirja/core';
import { useState } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLive } from '@/data/use-live';
import { useTasters } from '@/features/household/use-household';
import { round, stepFor } from '@/features/recipes/servings';
import { useApp } from '@/features/session/AppProvider';
import appTexts from '@/i18n';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Sheet, Stepper } from '@/ui';
import { DayChips } from './DayChips';
import { loadVersions } from './dishes';
import { planDish } from './store';
import { useShopper, useUsualTasters } from './use-plan';

export interface DishToPlan {
  recipeId: string;
  title: string;
  variantId?: string | null;
  /** Servings chosen on the recipe page. */
  servings?: number;
}

export const dishOf = (recipe: RecipeSummary): DishToPlan => ({
  recipeId: recipe.id,
  title: recipe.title,
});

interface PlanDishSheetProps {
  dish: DishToPlan | null;
  onClose: () => void;
  onPlanned: (entryId: string, date: string) => void;
}

/** Puts a dish on a day, from the recipe list or the recipe itself. */
export function PlanDishSheet({ dish, onClose, onPlanned }: PlanDishSheetProps) {
  return (
    <I18nextProvider i18n={appTexts}>
      <Sheet open={dish !== null} onClose={onClose} title={dish?.title ?? ''}>
        {dish ? <Form key={dish.recipeId} dish={dish} onPlanned={onPlanned} /> : null}
      </Sheet>
    </I18nextProvider>
  );
}

function Form({ dish, onPlanned }: { dish: DishToPlan } & Pick<PlanDishSheetProps, 'onPlanned'>) {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const today = useToday();
  const [date, setDate] = useState(today);
  const [slot, setSlot] = useState<MealSlot>('dinner');
  const [chosen, setServings] = useState<number | null>(dish.servings ?? null);
  const [chosenTasters, setTasterIds] = useState<string[] | null>(null);
  const usualTasters = useUsualTasters();
  const tasterIds = chosenTasters ?? usualTasters ?? [];
  const usual = useRecipeServings(dish);
  const servings = chosen ?? usual;
  return (
    <View style={styles.form}>
      <Field label={t('plan.day')}>
        <DayChips label={t('plan.day')} from={today} count={14} value={date} onChange={setDate} />
      </Field>
      <Field label={t('plan.meal')}>
        <SlotChips value={slot} onChange={setSlot} />
      </Field>
      <TasterChips value={tasterIds} onChange={setTasterIds} />
      <View style={styles.end}>
        {servings === undefined ? null : (
          <ServingsStepper value={servings} onChange={setServings} />
        )}
        <Button
          kind="primary"
          label={t('plan.add')}
          disabled={!shopper || servings === undefined}
          onPress={async () => {
            if (!shopper || servings === undefined) return;
            const id = await planDish(db, shopper, {
              date,
              slot,
              recipeId: dish.recipeId,
              recipeTitle: dish.title,
              variantId: dish.variantId ?? null,
              servings,
              tasterIds,
            });
            onPlanned(id, date);
          }}
        />
      </View>
    </View>
  );
}

function useRecipeServings(dish: DishToPlan): number | undefined {
  const choice = { recipeId: dish.recipeId, variantId: dish.variantId ?? null, versionId: null };
  return useLive(
    ['servings', dish.recipeId, dish.variantId],
    async (orm) => (await loadVersions(orm, [choice])).get(choice)?.servings ?? 1,
  );
}

export function ServingsStepper({
  value,
  onChange,
}: {
  value: number;
  onChange: (servings: number) => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <Stepper
      value={value}
      min={stepFor(value, -1)}
      max={999}
      step={stepFor(value, 1)}
      onChange={onChange}
      text={t('recipe.servings', {
        count: Math.ceil(value),
        amount: formatNumber(round(value), i18n.language, true),
      })}
      decreaseLabel={t('recipe.decrease')}
      increaseLabel={t('recipe.increase')}
    />
  );
}

export function SlotChips({
  value,
  onChange,
}: {
  value: MealSlot;
  onChange: (slot: MealSlot) => void;
}) {
  const { t } = useTranslation();
  return (
    <View role="radiogroup" aria-label={t('plan.meal')} style={styles.chips}>
      {mealSlots.map((slot) => (
        <Chip
          key={slot}
          single
          label={t(`plan.slots.${slot}`)}
          selected={slot === value}
          onPress={() => onChange(slot)}
        />
      ))}
    </View>
  );
}

/** Who eats along. Nothing when the household has no tasters. */
export function TasterChips({
  value,
  onChange,
}: {
  value: readonly string[];
  onChange: (tasterIds: string[]) => void;
}) {
  const { t } = useTranslation();
  const shopper = useShopper();
  const tasters = useTasters(shopper?.householdId ?? '');
  if (!tasters || tasters.length === 0) return null;
  return (
    <Field label={t('cook.tasters')}>
      <View style={styles.chips}>
        {tasters.map(({ id, name }) => {
          const selected = value.includes(id);
          return (
            <Chip
              key={id}
              label={name}
              selected={selected}
              onPress={() =>
                onChange(selected ? value.filter((other) => other !== id) : [...value, id])
              }
            />
          );
        })}
      </View>
    </Field>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  end: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
});
