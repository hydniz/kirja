import {
  api,
  type AiResult,
  type Deviation,
  type IngredientLine,
  type Step,
} from '@kirja/contracts';
import { formatNumber, mapQuantity, parseNumber, type RecipeContent } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { toRecipeText } from '@/features/ai/recipe-text';
import { aiErrorKey, startErrorCode } from '@/features/ai/error-codes';
import { useAiJob } from '@/features/ai/use-ai-job';
import { useApp } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Button, Input, Sheet, Text } from '@/ui';

const upper = (line: IngredientLine) =>
  line.quantity === null
    ? null
    : typeof line.quantity === 'number'
      ? line.quantity
      : line.quantity.max;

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
  const { api: client } = useApp();
  const [jobId, setJobId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const state = useAiJob(jobId);
  const options =
    state?.status === 'done' ? (state.job.result as AiResult<'substitution'>).options : [];
  const failed = state?.status === 'failed' ? state.error : problem;

  async function suggest() {
    if (!recipe) return;
    setProblem(null);
    try {
      const job = await client.call(api.startAiJob, {
        body: {
          task: 'substitution',
          input: { recipe: toRecipeText(recipe), lineId: line.id, language },
        },
      });
      setJobId(job.id);
    } catch (error) {
      setProblem(startErrorCode(error));
    }
  }
  const shown = upper(line);
  const [amount, setAmount] = useState(
    shown === null ? '' : formatNumber(shown * factor, language, true),
  );
  const [swap, setSwap] = useState('');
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
  const changedAmount = () => {
    const value = parseNumber(amount);
    if (value === null || shown === null) return null;
    const quantity = mapQuantity(line.quantity!, (part) => (part / shown) * (value / factor));
    return { ...base, kind: 'quantity_change' as const, from, to: { quantity, unit: line.unit } };
  };
  return (
    <Sheet open onClose={onClose} title={line.displayName}>
      <View style={styles.form}>
        {shown === null ? null : (
          <Input
            label={t('cook.amount')}
            value={amount}
            inputMode="decimal"
            onChangeText={setAmount}
            onSubmitEditing={() => {
              const deviation = changedAmount();
              if (deviation) done(deviation);
            }}
          />
        )}
        <Input
          label={t('cook.swap')}
          value={swap}
          onChangeText={setSwap}
          onSubmitEditing={() =>
            swap.trim() &&
            done({
              ...base,
              kind: 'substitution',
              from,
              to: { displayName: swap.trim(), quantity: null, unit: null },
            })
          }
        />
        {recipe && features?.ai && options.length === 0 ? (
          <View style={styles.start}>
            <Button
              label={t('cook.suggestSwap')}
              disabled={jobId !== null && !failed}
              onPress={() => void suggest()}
            />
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
        {failed ? (
          <Text variant="small" color="accent" role="alert">
            {t(aiErrorKey(failed))}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          <Button
            grow
            label={t('cook.skip')}
            onPress={() => done({ ...base, kind: 'omission', from, to: null })}
          />
          {current ? <Button grow label={t('cook.reset')} onPress={() => done(null)} /> : null}
          <Button
            grow
            kind="strong"
            label={t('common.save')}
            onPress={() => {
              if (swap.trim()) {
                return done({
                  ...base,
                  kind: 'substitution',
                  from,
                  to: { displayName: swap.trim(), quantity: null, unit: null },
                });
              }
              const deviation = changedAmount();
              if (deviation) done(deviation);
              else onClose();
            }}
          />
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
  const { t } = useTranslation();
  const minutesOf = (timerId: string, seconds: number) => {
    const changed = deviations.find(
      (item) => item.kind === 'time_change' && item.timerId === timerId,
    );
    return String(
      Math.round(
        ((changed?.to as { durationSec: number } | undefined)?.durationSec ?? seconds) / 60,
      ),
    );
  };
  const [minutes, setMinutes] = useState(() =>
    Object.fromEntries(
      step.timers.map((timer) => [
        timer.id,
        minutesOf(timer.id, timer.maxDurationSec ?? timer.durationSec),
      ]),
    ),
  );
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
      const value = parseNumber(minutes[timer.id] ?? '');
      const seconds = timer.maxDurationSec ?? timer.durationSec;
      if (value === null || Math.round(value * 60) === seconds) continue;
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
        <Button size="large" kind="strong" label={t('common.save')} onPress={save} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  start: { flexDirection: 'row' },
  option: { paddingVertical: space.sm, gap: 2 },
  form: { gap: space.lg },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
