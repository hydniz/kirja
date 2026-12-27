import type { Deviation, IngredientLine, Quantity, Step } from '@kirja/contracts';
import { formatNumber, mapQuantity, parseNumber, type RecipeContent } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { toRecipeText } from '@/features/ai/recipe-text';
import { AiButton, AiStatus } from '@/features/ai/AiProgress';
import { useAiTask } from '@/features/ai/use-ai-task';
import { platform } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Button, Input, Sheet, Text } from '@/ui';

const upper = (quantity: Quantity | null) =>
  quantity === null || typeof quantity === 'number' ? quantity : quantity.max;

interface IngredientSheetProps {
  /** The line as the version has it. */
  line: IngredientLine | null;
  /** Cooked servings divided by the servings of the version. */
  factor: number;
  language: string;
  /** What was changed on this line so far. */
  current: Deviation | null;
  /** The recipe, for replacements suggested by AI. */
  recipe?: RecipeContent;
  onClose: () => void;
  onChange: (deviation: Deviation | null) => void;
}

/** Two taps to note that an ingredient was changed, swapped or left out. */
export function IngredientSheet({ line, ...props }: IngredientSheetProps) {
  return line ? <IngredientForm key={line.id} line={line} {...props} /> : null;
}

function IngredientForm({
  line,
  factor,
  language,
  current,
  recipe,
  onClose,
  onChange,
}: IngredientSheetProps & { line: IngredientLine }) {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const task = useAiTask('substitution');
  const options = task.result?.options ?? [];
  const shown = upper(line.quantity);
  const inRecipe = shown === null ? '' : formatNumber(shown * factor, language, true);
  // What was changed before is what the fields go on with.
  const [before] = useState(() => {
    const to = current?.to as { quantity?: Quantity | null; displayName?: string } | null;
    const changed = current?.kind === 'quantity_change' ? upper(to?.quantity ?? null) : null;
    return {
      amount: changed === null ? inRecipe : formatNumber(changed * factor, language, true),
      swap: current?.kind === 'substitution' ? (to?.displayName ?? '') : '',
    };
  });
  const [amount, setAmount] = useState(before.amount);
  const [swap, setSwap] = useState(before.swap);
  const isWrong = shown !== null && amount.trim() !== '' && parseNumber(amount) === null;
  const base = {
    id: current?.id ?? platform.newId(),
    targetId: line.id,
    timerId: null,
    note: null,
  };
  const from = { quantity: line.quantity, unit: line.unit, displayName: line.displayName };
  const done = (deviation: Deviation | null) => {
    onChange(deviation);
    onClose();
  };
  /** Notes only what is different, so that a look at an ingredient changes nothing. */
  function save() {
    const name = swap.trim();
    if (name === before.swap && amount === before.amount) return onClose();
    if (name) {
      const to = { displayName: name, quantity: null, unit: null };
      return done({ ...base, kind: 'substitution', from, to });
    }
    const value = parseNumber(amount);
    if (value === null || shown === null || amount === inRecipe) return done(null);
    const quantity = shown
      ? mapQuantity(line.quantity!, (part) => (part / shown) * (value / factor))
      : value / factor;
    done({ ...base, kind: 'quantity_change', from, to: { quantity, unit: line.unit } });
  }
  return (
    <Sheet open onClose={onClose} title={line.displayName}>
      <View style={styles.form}>
        {shown === null ? null : (
          <Input
            label={t('cook.amount')}
            value={amount}
            inputMode="decimal"
            onChangeText={setAmount}
            error={isWrong ? t('cook.badNumber') : undefined}
            onSubmitEditing={() => !isWrong && save()}
          />
        )}
        <Input
          label={t('cook.swap')}
          value={swap}
          onChangeText={setSwap}
          onSubmitEditing={() => !isWrong && save()}
        />
        {recipe && features?.can.cooking && options.length === 0 ? (
          <View style={styles.start}>
            <AiButton
              task={task}
              label={t('cook.suggestSwap')}
              busyLabel={t('cook.suggestingSwap')}
              onPress={() =>
                void task.start({ recipe: toRecipeText(recipe), lineId: line.id, language })
              }
            />
            <AiStatus task={task} done={task.isDone ? t('cook.noSwap') : null} />
          </View>
        ) : null}
        {options.map((option) => (
          <Pressable
            key={option.text}
            role="button"
            onPress={() => setSwap(option.text)}
            style={styles.option}
          >
            <Text variant="bodyBold" color={swap === option.text ? 'accent' : 'ink'}>
              {option.text}
            </Text>
            {option.note ? (
              <Text variant="small" color="inkMuted">
                {option.note}
              </Text>
            ) : null}
          </Pressable>
        ))}
        <View style={styles.buttons}>
          <Button
            grow
            label={t('cook.skip')}
            onPress={() => done({ ...base, kind: 'omission', from, to: null })}
          />
          {current ? <Button grow label={t('cook.reset')} onPress={() => done(null)} /> : null}
          <Button grow kind="primary" label={t('common.save')} disabled={isWrong} onPress={save} />
        </View>
      </View>
    </Sheet>
  );
}

interface StepSheetProps {
  step: Step | null;
  deviations: readonly Deviation[];
  onClose: () => void;
  onChange: (deviations: Deviation[]) => void;
}

/** Times and the temperature of a step, as they were really used. */
export function StepAdjustSheet({ step, ...props }: StepSheetProps) {
  return step ? <StepForm key={step.id} step={step} {...props} /> : null;
}

function StepForm({ step, deviations, onClose, onChange }: StepSheetProps & { step: Step }) {
  const { t, i18n } = useTranslation();
  const minutesOf = (timerId: string, seconds: number) => {
    const changed = deviations.find(
      (item) => item.kind === 'time_change' && item.timerId === timerId,
    );
    const shown = (changed?.to as { durationSec: number } | undefined)?.durationSec ?? seconds;
    return formatNumber(shown / 60, i18n.language, false);
  };
  const [initial] = useState(() =>
    Object.fromEntries(
      step.timers.map((timer) => [
        timer.id,
        minutesOf(timer.id, timer.maxDurationSec ?? timer.durationSec),
      ]),
    ),
  );
  const [minutes, setMinutes] = useState(initial);
  const changedDegrees = deviations.find((item) => item.kind === 'temperature_change');
  const [degrees, setDegrees] = useState(
    step.temperature
      ? String(
          (changedDegrees?.to as { value: number } | undefined)?.value ?? step.temperature.value,
        )
      : '',
  );

  function save() {
    const next: Deviation[] = [];
    for (const timer of step.timers) {
      if (minutes[timer.id] === initial[timer.id]) {
        // 100 seconds are 1.67 minutes, a time nobody touched is not read back from that.
        next.push(
          ...deviations.filter((item) => item.kind === 'time_change' && item.timerId === timer.id),
        );
        continue;
      }
      const value = parseNumber(minutes[timer.id] ?? '');
      const seconds = timer.maxDurationSec ?? timer.durationSec;
      if (!value || Math.round(value * 60) === seconds) continue;
      next.push({
        id: platform.newId(),
        kind: 'time_change',
        targetId: step.id,
        timerId: timer.id,
        from: { durationSec: seconds },
        to: { durationSec: Math.round(value * 60) },
        note: null,
      });
    }
    const value = parseNumber(degrees);
    if (step.temperature && value !== null && value !== step.temperature.value) {
      next.push({
        id: platform.newId(),
        kind: 'temperature_change',
        targetId: step.id,
        timerId: null,
        from: { value: step.temperature.value, unit: step.temperature.unit },
        to: { value, unit: step.temperature.unit },
        note: null,
      });
    }
    onChange(next);
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={t('cook.adjustStep')}>
      <View style={styles.form}>
        {step.timers.map((timer) => (
          <Input
            key={timer.id}
            label={timer.label || t('timers.minutes')}
            value={minutes[timer.id] ?? ''}
            inputMode="decimal"
            onChangeText={(text) => setMinutes({ ...minutes, [timer.id]: text })}
          />
        ))}
        {step.temperature ? (
          <Input
            label={`°${step.temperature.unit}`}
            value={degrees}
            inputMode="numeric"
            onChangeText={setDegrees}
          />
        ) : null}
        <Button size="large" kind="primary" label={t('common.save')} onPress={save} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  start: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  option: { paddingVertical: space.sm, gap: 2 },
  form: { gap: space.lg },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
