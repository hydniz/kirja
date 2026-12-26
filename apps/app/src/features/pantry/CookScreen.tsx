import { leftoversOf, rankCookable } from '@kirja/core';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { TasterChips, PlanDishSheet, type DishToPlan } from '@/features/plan/PlanDishSheet';
import { removeEntry } from '@/features/plan/store';
import { useShopper, useUsualTasters } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { formatDayLong } from '@/lib/format';
import { useToday } from '@/lib/week';
import { Spot, BackButton, Screen, Text, UndoBar, type Undo } from '@/ui';
import { DishCard } from './DishCard';
import { NewRecipeButton } from './NewRecipeButton';
import { useCandidates, useStockAndPlan } from './use-pantry';
import { bestVariants, useSuitable } from './use-suitable';

const SHOWN = 20;

/** Recipes by how much of them is at home right now. */
export function CookScreen() {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const today = useToday();
  const usual = useUsualTasters();
  const [chosen, setChosen] = useState<string[] | null>(null);
  const tasterIds = chosen ?? usual ?? [];
  const isSuitable = useSuitable(tasterIds);
  const candidates = useCandidates();
  // Nothing is planned before today, so the whole pantry is free to use.
  const data = useStockAndPlan('');
  const pantry = useMemo(() => data && leftoversOf(data.stock, [], today), [data, today]);
  const [planning, setPlanning] = useState<DishToPlan | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const ranked =
    candidates && pantry
      ? bestVariants(rankCookable(candidates.filter(isSuitable), pantry)).slice(0, SHOWN)
      : null;
  return (
    <View style={styles.page}>
      <Screen title={t('pantry.cookTitle')} before={<BackButton fallback="/pantry" />}>
        <TasterChips value={tasterIds} onChange={setChosen} />
        {ranked?.length === 0 ? <Text color="inkMuted">{t('pantry.nothing')}</Text> : null}
        <Spot name="pantryCook.fits">
          {ranked?.map((entry) => (
            <DishCard
              key={entry.dish.recipeId}
              ranked={entry}
              onPlan={() =>
                setPlanning({
                  recipeId: entry.dish.recipeId,
                  title: entry.dish.title,
                  variantId: entry.dish.variantId,
                })
              }
            />
          ))}
        </Spot>
        {pantry && pantry.length > 0 ? (
          <NewRecipeButton leftovers={pantry} tasterIds={tasterIds} />
        ) : null}
      </Screen>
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

const styles = StyleSheet.create({ page: { flex: 1 } });
