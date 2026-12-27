import type { Deviation, IngredientLine, Step, StepTimer } from '@kirja/contracts';
import {
  applyDeviations,
  formatClock,
  ingredientLines,
  remainingSec,
  type RecipeContent,
} from '@kirja/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanResponder, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useServerFeatures } from '@/features/ai/features';
import type { RecipeData, RecipeView } from '@/features/recipes/queries';
import { amountOf, IngredientList } from '@/features/recipes/IngredientList';
import { StepList, StepText } from '@/features/recipes/StepList';
import { useIngredientFacts } from '@/features/recipes/use-recipe';
import { useCloseSync } from '@/features/session/use-close-sync';
import { useSettings } from '@/features/settings/use-settings';
import { dishColorCount } from '@/features/timers/colors';
import { ManualTimer } from '@/features/timers/ManualTimer';
import { TimerDock } from '@/features/timers/TimerDock';
import { stepTimerOf, useTimers } from '@/features/timers/TimerProvider';
import { goBack } from '@/lib/go-back';
import { platform } from '@/lib/platform';
import { useShortcut } from '@/lib/use-shortcut';
import { useStayAwake } from '@/lib/use-stay-awake';
import { useSimpleView } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, IconButton, Notice, Spot, Text, useWideLayout } from '@/ui';
import { IngredientSheet, StepAdjustSheet } from './AdjustSheets';
import { CookMenu } from './CookMenu';
import { ovenTask, PrepTask } from './PrepTask';
import { ReadAloud } from './ReadAloud';
import { spokenStep } from './spoken-step';
import { QuestionSheet } from './QuestionSheet';
import type { CookDraft } from './draft';
import { useCookProgress } from './use-draft';

/** The same dish keeps its color across timers. */
const colorOf = (recipeId: string) =>
  [...recipeId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % dishColorCount;

interface CookModeProps {
  data: RecipeData;
  view: RecipeView;
  initial: CookDraft;
  /** Stamp of the stored draft it goes on with. */
  basis: string | null;
}

/** Full screen, awake, large type: the recipe while cooking. */
export function CookMode({ data, view, initial, basis }: CookModeProps) {
  useStayAwake(true);
  const isSimple = useSimpleView();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const wide = useWideLayout();
  const settings = useSettings();
  const factsOf = useIngredientFacts();
  const { start, timers, now } = useTimers();
  useCloseSync();
  const {
    draft,
    setDraft,
    finish: keep,
  } = useCookProgress(initial, basis, () =>
    router.replace({ pathname: '/recipe/[id]', params: { id: initial.recipeId } }),
  );
  const [overview, setOverview] = useState(false);
  const [adjusting, setAdjusting] = useState<IngredientLine | null>(null);
  const [adjustingStep, setAdjustingStep] = useState<Step | null>(null);
  const [menu, setMenu] = useState(false);
  const [manual, setManual] = useState(false);
  const [asking, setAsking] = useState(false);
  const features = useServerFeatures();
  const { recipe } = data;
  const { version } = view;

  const factor = draft.servings / version.servings;
  const content = useMemo(
    () => ({ ...view.content, ...applyDeviations(view.content, draft.deviations, platform.newId) }),
    [view.content, draft.deviations],
  );
  const lines = ingredientLines(content);
  const system = settings?.units ?? 'metric';
  const options = { factor, system, language: content.language, factsOf };
  const amountFor = (line: IngredientLine) => amountOf(line, options).text;
  const steps = content.steps;
  const step = draft.step < 0 ? null : (steps[draft.step] ?? null);
  const lastNotes = data.sessions
    .filter((session) => session.notes.trim() !== '')
    .sort((a, b) => b.finishedAt - a.finishedAt)[0]?.notes;

  const go = (index: number) =>
    setDraft((current) => ({ ...current, step: Math.max(-1, Math.min(steps.length - 1, index)) }));
  useShortcut('ArrowRight', () => go(draft.step + 1));
  useShortcut('ArrowLeft', () => go(draft.step - 1));
  useShortcut(' ', () => go(draft.step + 1));
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 2,
      onPanResponderRelease: (_, { dx }) =>
        setDraft((current) => ({
          ...current,
          step: Math.max(-1, Math.min(steps.length - 1, current.step + (dx < 0 ? 1 : -1))),
        })),
    }),
  );

  /** Two timers of a step with the same name, or none, are told apart by a number. */
  function timerName(timer: StepTimer, from: Step) {
    const name = timer.label || content.title;
    const same = from.timers.filter((other) => (other.label || content.title) === name);
    const place = same.findIndex((other) => other.id === timer.id);
    return same.length > 1 ? `${name} ${place + 1}` : name;
  }
  function startTimer(timer: StepTimer, from: Step) {
    void start({
      label: timerName(timer, from),
      durationSec: timer.maxDurationSec ?? timer.durationSec,
      rangeMinSec: timer.maxDurationSec ? timer.durationSec : null,
      colorKey: colorOf(recipe.id),
      recipeId: recipe.id,
      stepId: from.id,
    });
  }
  const timerSeconds = (timer: StepTimer) => {
    const changed = draft.deviations.find(
      (item) => item.kind === 'time_change' && item.timerId === timer.id,
    );
    return (changed?.to as { durationSec: number } | undefined)?.durationSec;
  };

  const setLineDeviation = (lineId: string, deviation: Deviation | null) =>
    setDraft((current) => ({
      ...current,
      deviations: [
        ...current.deviations.filter((item) => item.targetId !== lineId || !isLineChange(item)),
        ...(deviation ? [deviation] : []),
      ],
    }));

  const toggleChecked = (id: string) =>
    setDraft((current) => ({
      ...current,
      checked: current.checked.includes(id)
        ? current.checked.filter((item) => item !== id)
        : [...current.checked, id],
    }));

  const ovenMode = settings?.ovenMode ?? 'top_bottom';
  const oven = ovenTask(content, { system, ovenMode, t });
  // Before the first step they are what the page is about.
  const ingredientsAside = wide && (step !== null || overview);

  const ingredients = (
    <Spot name="cook.ingredients" style={styles.section}>
      <IngredientList
        groups={ingredientGroupsWithOmitted(view.content, content)}
        hasBoxes
        checked={new Set(draft.checked)}
        onToggle={toggleChecked}
        onAdjust={
          isSimple
            ? undefined
            : (line) =>
                setAdjusting(ingredientLines(view.content).find(({ id }) => id === line.id) ?? line)
        }
        {...options}
      />
    </Spot>
  );

  const current = step ? (
    <View style={styles.stepView} {...swipe.panHandlers}>
      <View style={styles.stepHead}>
        <Text variant="meta" color="inkMuted" style={styles.grow}>
          {t('cook.step', { number: draft.step + 1, count: steps.length })}
        </Text>
        {!isSimple && (step.timers.length > 0 || step.temperature) ? (
          <IconButton
            icon="edit"
            kind="quiet"
            label={t('cook.adjustStep')}
            caption={t('common.change')}
            onPress={() => setAdjustingStep(step)}
          />
        ) : null}
      </View>
      <StepText
        key={step.id}
        step={step}
        language={content.language}
        lines={lines}
        system={system}
        ovenMode={settings?.ovenMode ?? 'top_bottom'}
        amountFor={amountFor}
        showAmounts
        variant="large"
        onTimer={(timer) => startTimer(timer, step)}
      />
      <ReadAloud
        key={`read/${step.id}`}
        language={content.language}
        text={spokenStep(step, {
          lines,
          amountFor,
          system,
          ovenMode,
          language: content.language,
          t,
        })}
      />
      {step.timers.length > 0 ? (
        <View style={styles.timers}>
          {step.timers.map((timer) => {
            const seconds = timerSeconds(timer) ?? timer.maxDurationSec ?? timer.durationSec;
            const running = stepTimerOf(timers, {
              recipeId: recipe.id,
              stepId: step.id,
              label: timerName(timer, step),
            });
            return (
              <Button
                key={timer.id}
                size="large"
                icon="clock"
                kind={running ? 'selected' : undefined}
                label={`${timer.label || t('timers.new')}  ${formatClock(
                  running ? remainingSec(running, now) : seconds,
                )}`}
                onPress={() =>
                  startTimer(
                    {
                      ...timer,
                      durationSec: seconds,
                      maxDurationSec: timerSeconds(timer) ? null : timer.maxDurationSec,
                    },
                    step,
                  )
                }
              />
            );
          })}
        </View>
      ) : null}
    </View>
  ) : (
    <View style={styles.section}>
      {lastNotes ? <Notice text={t('cook.lastTime', { notes: lastNotes })} /> : null}
      <Text variant="heading">{t('cook.prepare')}</Text>
      {oven ? (
        <PrepTask {...oven} isDone={draft.checked.includes(oven.id)} onToggle={toggleChecked} />
      ) : null}
      {ingredients}
    </View>
  );

  async function finish() {
    await keep();
    router.replace({
      pathname: '/recipe/[id]/log',
      params: { id: recipe.id, version: version.id, cooked: '1' },
    });
  }

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <IconButton
          icon="close"
          label={t('common.close')}
          onPress={() => goBack({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
        />
        <Text variant="bodyBold" numberOfLines={2} style={styles.grow}>
          {content.title}
        </Text>
        {features?.can.cooking && !isSimple ? (
          <Spot name="cook.ask">
            <IconButton
              icon="question"
              label={t('cook.ask')}
              caption={t('common.ask')}
              onPress={() => setAsking(true)}
            />
          </Spot>
        ) : null}
        {isSimple ? null : (
          <Spot name="cook.more">
            <IconButton
              icon="more"
              label={t('common.more')}
              aria-haspopup="dialog"
              onPress={() => setMenu(true)}
            />
          </Spot>
        )}
      </View>
      <View style={[styles.body, wide && styles.bodyWide]}>
        {ingredientsAside ? (
          <ScrollView style={styles.side} contentContainerStyle={styles.sideContent}>
            {ingredients}
          </ScrollView>
        ) : null}
        <ScrollView
          style={styles.grow}
          contentContainerStyle={[
            styles.main,
            wide && styles.mainWide,
            // A short step sits where one looks from the stove.
            wide && step && !overview ? styles.centered : null,
          ]}
        >
          {overview ? (
            <StepList
              language={content.language}
              steps={steps}
              lines={lines}
              title={content.title}
              system={system}
              ovenMode={settings?.ovenMode ?? 'top_bottom'}
              amountFor={amountFor}
            />
          ) : (
            current
          )}
        </ScrollView>
      </View>
      <View style={ingredientsAside && styles.beside}>
        {overview ? (
          <View style={[styles.nav, wide && styles.navWide]}>
            <Button
              size="large"
              grow
              kind="primary"
              label={t('cook.oneByOne')}
              onPress={() => setOverview(false)}
            />
          </View>
        ) : (
          <Spot name="cook.steps" style={wide ? { ...styles.nav, ...styles.navWide } : styles.nav}>
            <Button
              size="large"
              grow
              icon="back"
              label={t('cook.back')}
              disabled={draft.step < 0}
              onPress={() => go(draft.step - 1)}
            />
            {draft.step < steps.length - 1 ? (
              <Button
                size="large"
                grow
                kind="primary"
                label={draft.step < 0 ? t('cook.begin') : t('cook.next')}
                onPress={() => go(draft.step + 1)}
              />
            ) : (
              <Button size="large" grow kind="primary" label={t('cook.finish')} onPress={finish} />
            )}
          </Spot>
        )}
      </View>
      <View style={{ paddingBottom: insets.bottom }}>
        <TimerDock />
      </View>
      <IngredientSheet
        line={adjusting}
        factor={factor}
        language={content.language}
        recipe={content}
        current={
          draft.deviations.find((item) => item.targetId === adjusting?.id && isLineChange(item)) ??
          null
        }
        onClose={() => setAdjusting(null)}
        onChange={(deviation) => adjusting && setLineDeviation(adjusting.id, deviation)}
      />
      <StepAdjustSheet
        step={adjustingStep}
        deviations={draft.deviations.filter((item) => item.targetId === adjustingStep?.id)}
        onClose={() => setAdjustingStep(null)}
        onChange={(next) =>
          setDraft((current) => ({
            ...current,
            deviations: [
              ...current.deviations.filter(
                (item) =>
                  item.targetId !== adjustingStep?.id ||
                  (item.kind !== 'time_change' && item.kind !== 'temperature_change'),
              ),
              ...next,
            ],
          }))
        }
      />
      <QuestionSheet
        open={asking}
        onClose={() => setAsking(false)}
        content={content}
        servings={draft.servings}
        step={step && !overview ? { id: step.id, number: draft.step + 1 } : null}
      />
      <CookMenu
        open={menu}
        onClose={() => setMenu(false)}
        servings={draft.servings}
        onServings={(servings) => setDraft({ ...draft, servings })}
        isOverview={overview}
        onOverview={setOverview}
        onTimer={() => setManual(true)}
        onFinish={() => void finish()}
      />
      <ManualTimer open={manual} onClose={() => setManual(false)} />
    </View>
  );
}

const isLineChange = (deviation: Deviation) =>
  deviation.kind === 'quantity_change' ||
  deviation.kind === 'substitution' ||
  deviation.kind === 'omission';

/** Left out ingredients stay in the list, crossed out by being checked, so they can be reset. */
function ingredientGroupsWithOmitted(
  original: Pick<RecipeContent, 'ingredientGroups'>,
  changed: Pick<RecipeContent, 'ingredientGroups'>,
) {
  const kept = new Map(ingredientLines(changed).map((line) => [line.id, line]));
  return original.ingredientGroups.map((group) => ({
    ...group,
    items: group.items.map(
      (line) =>
        kept.get(line.id) ?? { ...line, quantity: null, unit: null, note: null, preparation: null },
    ),
  }));
}

/** Starts cook mode with what was collected last time for this version, or fresh. */
export function newDraft(
  view: RecipeView,
  servings: number,
  previous: CookDraft | null,
): CookDraft {
  if (previous && previous.versionId === view.version.id) return previous;
  return {
    recipeId: view.version.recipeId,
    variantId: view.variant.id,
    versionId: view.version.id,
    language: view.content.language,
    servings,
    startedAt: Date.now(),
    activeSeconds: 0,
    deviations: [],
    checked: [],
    step: -1,
  };
}

/** Width of the ingredients next to the step. */
const SIDE = 360;

const styles = StyleSheet.create({
  page: { flex: 1 },
  grow: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  body: { flex: 1 },
  bodyWide: { flexDirection: 'row', gap: space.xl, paddingHorizontal: space.lg },
  side: { width: SIDE, flexGrow: 0 },
  // Below the step, not below the ingredients.
  beside: { paddingLeft: SIDE + space.xl },
  sideContent: { paddingVertical: space.lg },
  main: { padding: space.lg, gap: space.lg },
  mainWide: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingVertical: space.xxl },
  centered: { flexGrow: 1, justifyContent: 'center' },
  section: { gap: space.lg },
  stepView: { gap: space.xl },
  stepHead: { flexDirection: 'row', alignItems: 'center' },
  timers: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  nav: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  navWide: { width: '100%', maxWidth: 760, alignSelf: 'center' },
});
