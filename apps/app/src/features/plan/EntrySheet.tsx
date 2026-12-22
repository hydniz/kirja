import type { MealSlot } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useMembers } from '@/features/household/use-household';
import { useLibraries } from '@/features/library/use-libraries';
import { forkRecipe } from '@/features/recipes/store';
import { useAuthor, useRecipe, useVariantName } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { formatDayLong } from '@/lib/format';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, Notice, Sheet, Text } from '@/ui';
import { Conflicts } from './Conflicts';
import { DayPicker } from './DayPicker';
import { ServingsStepper, SlotField, TasterChips } from './PlanDishSheet';
import { changeEntry, type EntryChanges } from './store';
import { useShopper, type Conflict, type PlannedMeal } from './use-plan';

interface EntrySheetProps {
  meal: PlannedMeal | null;
  conflicts: readonly Conflict[];
  onClose: () => void;
  onRemove: () => void;
  onToggleList: () => void;
  onMove: (date: string, slot: MealSlot) => void;
  onRepeat: (dates: string[], slot: MealSlot) => void;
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

function Entry({ meal, conflicts, onClose, ...on }: EntrySheetProps & { meal: PlannedMeal }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const { entry } = meal;
  const recipe = useRecipe(entry.recipeId);
  const nameOf = useVariantName(recipe);
  const [note, setNote] = useState(entry.note);
  const [mode, setMode] = useState<'move' | 'repeat' | null>(null);
  const change = (changes: EntryChanges) => {
    if (shopper) void changeEntry(db, shopper, entry.id, changes);
  };
  if (mode) {
    return (
      <Days
        key={mode}
        mode={mode}
        meal={meal}
        onCancel={() => setMode(null)}
        onDone={(dates, slot) =>
          mode === 'move' ? on.onMove(dates[0]!, slot) : on.onRepeat(dates, slot)
        }
      />
    );
  }
  const variantId = entry.variantId ?? recipe?.recipe.defaultVariantId;
  return (
    <View style={styles.form}>
      {recipe === null ? <Text color="inkMuted">{t('recipe.gone')}</Text> : null}
      <ShareNotice meal={meal} onShared={change} />
      {conflicts.length > 0 ? (
        <View style={styles.conflicts}>
          <Conflicts conflicts={conflicts} onLeave={onClose} />
        </View>
      ) : null}
      <Field label={t('plan.day')}>
        <View style={styles.day}>
          <Text variant="bodyBold" style={styles.grow}>
            {formatDayLong(entry.date)}
          </Text>
          <Button icon="plan" label={t('plan.move')} onPress={() => setMode('move')} />
          <Button icon="copy" label={t('plan.repeat')} onPress={() => setMode('repeat')} />
        </View>
      </Field>
      <SlotField
        dates={[entry.date]}
        except={entry.id}
        value={entry.slot}
        onChange={(slot) => change({ slot })}
      />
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
      <Button
        size="large"
        kind={meal.isListed ? 'outline' : 'primary'}
        icon="shopping"
        label={t(meal.isListed ? 'plan.takeOffList' : 'plan.putOnList')}
        disabled={!meal.isListed && !meal.version}
        onPress={on.onToggleList}
      />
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
        <Button icon="trash" label={t('common.remove')} onPress={on.onRemove} />
      </View>
    </View>
  );
}

/** Chooses where a dish goes: one day to move it to, or several to cook it again. */
function Days({
  mode,
  meal: { entry },
  onCancel,
  onDone,
}: {
  mode: 'move' | 'repeat';
  meal: PlannedMeal;
  onCancel: () => void;
  onDone: (dates: string[], slot: MealSlot) => void;
}) {
  const { t } = useTranslation();
  const [dates, setDates] = useState<string[]>(mode === 'move' ? [entry.date] : []);
  const [slot, setSlot] = useState(entry.slot);
  const isSame = mode === 'move' && dates[0] === entry.date && slot === entry.slot;
  const toggle = (date: string) =>
    setDates((current) =>
      mode === 'move'
        ? [date]
        : current.includes(date)
          ? current.filter((other) => other !== date)
          : [...current, date].sort(),
    );
  return (
    <View style={styles.form}>
      <DayPicker
        label={t(mode === 'move' ? 'plan.moveTo' : 'plan.repeatOn')}
        multiple={mode === 'repeat'}
        value={dates}
        start={entry.date}
        onPick={toggle}
      />
      <SlotField
        dates={dates}
        except={mode === 'move' ? entry.id : undefined}
        value={slot}
        onChange={setSlot}
      />
      <View style={styles.end}>
        <Button size="large" grow label={t('common.cancel')} onPress={onCancel} />
        <Button
          size="large"
          grow
          kind="primary"
          label={mode === 'move' ? t('plan.move') : t('plan.planDays', { count: dates.length })}
          disabled={dates.length === 0 || isSame}
          onPress={() => onDone(dates, slot)}
        />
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
  grow: { flex: 1 },
  day: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  end: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
