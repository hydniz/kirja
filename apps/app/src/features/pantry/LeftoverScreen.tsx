import {
  addDays,
  daysFrom,
  FITS_WELL,
  leftoversOf,
  rankForLeftovers,
  weekdayOf,
} from '@kirja/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { TasterChips } from '@/features/plan/PlanDishSheet';
import { planDish } from '@/features/plan/store';
import { useShopper, useUsualTasters } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { formatDay } from '@/lib/format';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { BackButton, Chip, Field, Screen, Section, Text } from '@/ui';
import { DishCard } from './DishCard';
import { NewRecipeButton } from './NewRecipeButton';
import { useCandidates, useStockAndPlan, type DishCandidate } from './use-pantry';
import { bestVariants, useSuitable } from './use-suitable';

const SHOWN = 5;
const SHOWN_LEFTOVERS = 16;
const isWeekend = (date: string) => weekdayOf(date) === 0 || weekdayOf(date) === 6;

/** Finds a dish for the weekend that uses what the planned ones leave over. */
export function LeftoverScreen({ initial }: { initial: string | null }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const today = useToday();
  const amountText = useAmountText();
  const days = daysFrom(today, 14).filter(isWeekend);
  const [date, setDate] = useState(() => (initial && initial >= today ? initial : days[0]!));
  const offered = days.includes(date) ? days : [date, ...days];
  const usual = useUsualTasters();
  const [chosen, setChosen] = useState<string[] | null>(null);
  const tasterIds = chosen ?? usual ?? [];
  const isSuitable = useSuitable(tasterIds);
  const candidates = useCandidates();
  const [without, setWithout] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const data = useStockAndPlan(addDays(date, -1));
  const leftovers = useMemo(
    () => data && leftoversOf(data.stock.copy(), data.planned, today),
    [data, today],
  );
  const shown = (leftovers ?? [])
    .filter((item) => item.product.aisle !== 'spices')
    .slice(0, SHOWN_LEFTOVERS);
  const used = (leftovers ?? []).filter((item) => !without.has(item.product.key));
  const ranked = candidates
    ? bestVariants(rankForLeftovers(candidates.filter(isSuitable), used, candidates.length)).slice(
        0,
        SHOWN,
      )
    : [];
  const fits = (ranked[0]?.score ?? 0) >= FITS_WELL;

  async function plan(dish: DishCandidate) {
    if (!shopper || busy) return;
    setBusy(true);
    await planDish(db, shopper, {
      date,
      slot: 'dinner',
      recipeId: dish.recipeId,
      variantId: dish.variantId,
      recipeTitle: dish.title,
      tasterIds,
      isLeftoverMeal: true,
      toList: true,
    });
    router.dismissTo('/plan');
  }

  return (
    <Screen title={t('pantry.leftovers')} before={<BackButton />}>
      <Field label={t('plan.day')}>
        <View role="radiogroup" aria-label={t('plan.day')} style={styles.chips}>
          {offered.map((day) => (
            <Chip
              key={day}
              single
              label={formatDay(day)}
              selected={day === date}
              onPress={() => setDate(day)}
            />
          ))}
        </View>
      </Field>
      <TasterChips value={tasterIds} onChange={setChosen} />
      {leftovers && shown.length === 0 ? (
        <Text color="inkMuted">{t('pantry.noLeftovers')}</Text>
      ) : null}
      {shown.length > 0 ? (
        <Section title={t('pantry.what')}>
          <View style={styles.chips}>
            {shown.map((item, index) => {
              const { key, name } = item.product;
              return (
                <Chip
                  key={index}
                  label={[amountText(item, item.product), name].filter(Boolean).join(' ')}
                  selected={!without.has(key)}
                  onPress={() => {
                    const next = new Set(without);
                    if (!next.delete(key)) next.add(key);
                    setWithout(next);
                  }}
                />
              );
            })}
          </View>
        </Section>
      ) : null}
      {ranked.length > 0 ? (
        <Section title={t('pantry.fits')}>
          <View>
            {ranked.map((entry) => (
              <DishCard
                key={entry.dish.recipeId}
                ranked={entry}
                onPlan={() => void plan(entry.dish)}
              />
            ))}
          </View>
        </Section>
      ) : null}
      {used.length > 0 ? (
        <NewRecipeButton leftovers={used} tasterIds={tasterIds} strong={!fits} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
