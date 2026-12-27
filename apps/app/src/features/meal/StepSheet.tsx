import { clockOf, formatDuration } from '@kirja/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, Field, Sheet, Stepper, Text } from '@/ui';
import { changeStep, pinStep, type Meal } from './store';
import type { useMealActions } from './use-meal';
import { openAction, type MealSlot, type MealView } from './view';

const MINUTE = 60_000;
const START_STEP = 5;
const MAX_MIN = 48 * 60;

interface StepSheetProps {
  meal: Meal;
  view: MealView;
  /** `slotKey` of the step, null while closed. */
  open: string | null;
  onClose: () => void;
  actions: ReturnType<typeof useMealActions>;
}

/** One step in full: its text, how long it takes, when it starts and what can be done now. */
export function StepSheet({ meal, view, open, onClose, actions }: StepSheetProps) {
  const { t } = useTranslation();
  const step = open === null ? undefined : view.steps.get(open);
  const slot = [...view.running, ...view.planned].find(({ key }) => key === open);
  if (!step) return <Sheet open={false} onClose={onClose} title="" children={null} />;
  const { key, dish, plan, text } = step;
  const act = (run: () => unknown) => () => {
    onClose();
    void run();
  };
  return (
    <Sheet open onClose={onClose} title={dish.title}>
      <View style={styles.content}>
        <Text>{text}</Text>
        {slot ? <Times meal={meal} step={slot} actions={actions} /> : null}
        <View style={styles.buttons}>
          {slot ? <Doing step={slot} act={act} actions={actions} /> : null}
          {meal.marks[key] ? (
            <Button
              size="large"
              grow
              label={t('meal.reset')}
              onPress={act(() => actions.reset(key))}
            />
          ) : null}
          <Button
            size="large"
            grow
            label={t('meal.cookMode')}
            onPress={act(() =>
              router.push({
                pathname: '/cook/[id]',
                params: {
                  id: dish.recipeId,
                  version: dish.versionId,
                  servings: String(dish.servings),
                  step: plan.id,
                },
              }),
            )}
          />
        </View>
      </View>
    </Sheet>
  );
}

function Doing({
  step,
  act,
  actions,
}: {
  step: MealSlot;
  act: (run: () => unknown) => () => void;
  actions: StepSheetProps['actions'];
}) {
  const { t } = useTranslation();
  if (step.slot.state === 'planned') {
    return (
      <Button
        size="large"
        grow
        kind="primary"
        label={t('timers.start')}
        onPress={act(() => actions.begin(step))}
      />
    );
  }
  return (
    <>
      {openAction(step)?.kind === 'timer' ? (
        <Button
          size="large"
          grow
          kind="primary"
          label={t('meal.timer')}
          onPress={act(() => actions.beginTimer(step))}
        />
      ) : null}
      <Button
        size="large"
        grow
        label={t('meal.done')}
        onPress={act(() => actions.finish(step.key))}
      />
    </>
  );
}

function Times({
  meal,
  step: { key, dish, plan, slot, timers },
  actions,
}: {
  meal: Meal;
  step: MealSlot;
  actions: StepSheetProps['actions'];
}) {
  const { t, i18n } = useTranslation();
  const minutes = (seconds: number) => Math.round(seconds / 60);
  const change = (changes: Parameters<typeof changeStep>[3]) =>
    actions.update(changeStep(meal, dish.id, plan.id, changes));
  const by = (value: number) => (value >= 60 ? 15 : value >= 15 ? 5 : 1);
  const labels = (name: string) => ({
    decreaseLabel: `${name}: ${t('settings.fewer')}`,
    increaseLabel: `${name}: ${t('settings.more')}`,
  });
  const text = (value: number) => (value === 0 ? '0' : formatDuration(value * 60, i18n.language));
  const work = minutes(plan.activeSec);
  const wait = minutes(plan.passiveSec);
  return (
    <View style={styles.times}>
      <Field label={t('meal.work')}>
        <Stepper
          value={work}
          min={0}
          max={MAX_MIN}
          step={by(work)}
          text={text(work)}
          onChange={(value) => change({ activeSec: value * 60 })}
          {...labels(t('meal.work'))}
        />
      </Field>
      {timers.length > 0 ? null : (
        <Field label={t('meal.wait')}>
          <Stepper
            value={wait}
            min={0}
            max={MAX_MIN}
            step={by(wait)}
            text={text(wait)}
            onChange={(value) => change({ passiveSec: value * 60 })}
            {...labels(t('meal.wait'))}
          />
        </Field>
      )}
      {slot.state === 'planned' ? (
        <Field label={t('meal.startAt')}>
          <View style={styles.row}>
            <Stepper
              value={slot.start / MINUTE}
              min={0}
              max={Number.MAX_SAFE_INTEGER}
              step={START_STEP}
              text={clockOf(slot.start)}
              onChange={(value) => actions.update(pinStep(meal, key, value * MINUTE))}
              decreaseLabel={t('meal.earlier')}
              increaseLabel={t('meal.later')}
            />
            {meal.pins[key] === undefined ? null : (
              <Button
                kind="quiet"
                label={t('meal.unpin')}
                onPress={() => actions.update(pinStep(meal, key, null))}
              />
            )}
          </View>
        </Field>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingTop: space.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
