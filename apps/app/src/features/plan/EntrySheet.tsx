import { startOfWeek } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useMembers } from '@/features/household/use-household';
import { useLibraries } from '@/features/library/use-libraries';
import { forkRecipe } from '@/features/recipes/store';
import { useAuthor, useRecipe, useVariantName } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { firstWeekday, useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, Notice, Sheet, Text } from '@/ui';
import { DayChips } from './DayChips';
import { ServingsStepper, SlotChips, TasterChips } from './PlanDishSheet';
import { Conflicts } from './PlanScreen';
import { changeEntry, repeatEntry, type EntryChanges } from './store';
import { useShopper, type Conflict, type PlannedMeal } from './use-plan';

interface EntrySheetProps {
  meal: PlannedMeal | null;
  conflicts: readonly Conflict[];
  onClose: () => void;
  onRemove: () => void;
}

/** One planned dish. Every change counts right away. */
export function EntrySheet({ meal, ...props }: EntrySheetProps) {
  return (
    <Sheet
      open={meal !== null}
      onClose={props.onClose}
      title={meal ? (meal.version?.title ?? meal.entry.recipeTitle) : ''}
    >
      {meal ? <Entry key={meal.entry.id} meal={meal} {...props} /> : null}
    </Sheet>
  );
}

function Entry({ meal, conflicts, onClose, onRemove }: EntrySheetProps & { meal: PlannedMeal }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const today = useToday();
  const { entry } = meal;
  const recipe = useRecipe(entry.recipeId);
  const nameOf = useVariantName(recipe);
  const [note, setNote] = useState(entry.note);
  const [repeating, setRepeating] = useState(false);
  // The days shown stay where they are when the dish moves to another one.
  const [firstDay] = useState(() => startOfWeek(entry.date, firstWeekday()));
  const change = (changes: EntryChanges) => {
    if (shopper) void changeEntry(db, shopper, entry.id, changes);
  };
  if (repeating) {
    return (
      <View style={styles.form}>
        <Field label={t('plan.repeatOn')}>
          <DayChips
            label={t('plan.repeatOn')}
            from={today}
            count={21}
            value={null}
            onChange={(date) => {
              if (shopper) void repeatEntry(db, shopper, entry, date);
              onClose();
            }}
          />
        </Field>
      </View>
    );
  }
  const variantId = entry.variantId ?? recipe?.recipe.defaultVariantId;
  return (
    <View style={styles.form}>
      {recipe === null ? <Text color="inkMuted">{t('recipe.gone')}</Text> : null}
      <ShareNotice meal={meal} onShared={change} />
      {conflicts.length > 0 ? (
        <View style={styles.conflicts}>
          <Conflicts conflicts={conflicts} />
        </View>
      ) : null}
      <Field label={t('plan.day')}>
        <DayChips
          label={t('plan.day')}
          from={firstDay}
          count={14}
          value={entry.date}
          onChange={(date) => change({ date })}
        />
      </Field>
      <Field label={t('plan.meal')}>
        <SlotChips value={entry.slot} onChange={(slot) => change({ slot })} />
      </Field>
      {recipe && recipe.variants.length > 1 ? (
        <Field label={t('recipe.variant')}>
          <View role="radiogroup" aria-label={t('recipe.variant')} style={styles.chips}>
            {recipe.variants.map((variant) => (
              <Chip
                key={variant.id}
                single
                label={nameOf(variant)}
                selected={variant.id === variantId}
                onPress={() => change({ variantId: variant.id, versionId: null })}
              />
            ))}
          </View>
        </Field>
      ) : null}
      <TasterChips value={entry.tasterIds} onChange={(tasterIds) => change({ tasterIds })} />
      <Input
        label={t('plan.note')}
        value={note}
        onChangeText={setNote}
        onBlur={() => {
          if (note.trim() !== entry.note) change({ note: note.trim() });
        }}
        maxLength={500}
      />
      <View style={styles.end}>
        <ServingsStepper value={entry.servings} onChange={(servings) => change({ servings })} />
      </View>
      <View style={styles.end}>
        {recipe ? (
          <Button
            kind="strong"
            label={t('plan.open')}
            onPress={() => {
              onClose();
              router.push({
                pathname: '/recipe/[id]',
                params: {
                  id: entry.recipeId,
                  ...(entry.variantId ? { variant: entry.variantId } : {}),
                  ...(entry.versionId ? { version: entry.versionId } : {}),
                },
              });
            }}
          />
        ) : null}
        <Button label={t('plan.repeat')} onPress={() => setRepeating(true)} />
        <Button icon="trash" label={t('common.remove')} onPress={onRemove} />
      </View>
    </View>
  );
}

/** Private recipes stay private. A copy in the library of the household shows everyone all of it. */
function ShareNotice({
  meal: { entry, library },
  onShared,
}: {
  meal: PlannedMeal;
  onShared: (changes: EntryChanges) => void;
}) {
  const { t } = useTranslation();
  const { db } = useApp();
  const author = useAuthor();
  const members = useMembers(entry.householdId);
  const target = useLibraries()?.find((item) => item.householdId === entry.householdId);
  const [busy, setBusy] = useState(false);
  if (library?.kind !== 'personal' || !target || !members || members.length < 2) return null;

  async function share(libraryId: string) {
    setBusy(true);
    const { recipeId, idOf } = await forkRecipe(db, author, entry.recipeId, libraryId);
    onShared({
      recipeId,
      variantId: entry.variantId && idOf(entry.variantId),
      versionId: entry.versionId && idOf(entry.versionId),
    });
  }
  return (
    <Notice text={t('plan.private')}>
      <Button label={t('plan.share')} disabled={busy} onPress={() => void share(target.id)} />
    </Notice>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  conflicts: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  end: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
