import {
  clockOf,
  dayOf,
  formatClock,
  formatDuration,
  momentOf,
  pinFor,
  remainingSec,
  type ScheduleWarning,
} from '@kirja/core';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useServerFeatures } from '@/features/ai/features';
import { aiErrorKey } from '@/features/ai/error-codes';
import { dishColor } from '@/features/timers/colors';
import { TimerDock } from '@/features/timers/TimerDock';
import { useTimers } from '@/features/timers/TimerProvider';
import { goBack } from '@/lib/go-back';
import { formatDayLong } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useStayAwake } from '@/lib/use-stay-awake';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
  Spot,
  BackButton,
  Button,
  Confirm,
  Icon,
  IconButton,
  Notice,
  Screen,
  Section,
  Spinner,
  Sheet,
  SortableList,
  Text,
  TimeField,
} from '@/ui';
import { useEstimates } from './estimates';
import { StepSheet } from './StepSheet';
import { changeMeal, isAllDone, pinStep, type Meal } from './store';
import { useMealActions, useMealView } from './use-meal';
import { isCounting, nextAction, type MealSlot, type MealView, type NextAction } from './view';

/** All dishes of a meal on one line of time, with what to do next at the bottom. */
export function MealTimeline({ meal }: { meal: Meal }) {
  useStayAwake(true);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const view = useMealView(meal)!;
  const actions = useMealActions(meal);
  const now = useNow(15_000);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'time' | 'end' | null>(null);
  const finished = isAllDone(meal);
  const next = nextAction(view);
  const isPaused = meal.pausedAt !== null;
  // A meal for tomorrow starts below the line of now, which only shows a time.
  const firstDay = view.planned[0] && dayOf(view.planned[0].slot.start);

  function move(from: number, to: number) {
    const slots = view.planned.map(({ slot }) => slot);
    const start = pinFor(slots, from, to);
    if (start !== null) actions.update(pinStep(meal, slots[from]!.key, start));
  }
  return (
    <View style={styles.page}>
      <View style={styles.grow}>
        <Screen
          title={t('meal.title')}
          before={<BackButton />}
          actions={
            <>
              <IconButton
                icon="edit"
                label={t('common.edit')}
                onPress={() => router.push('/meal?edit=1')}
              />
              <IconButton icon="trash" label={t('meal.end')} onPress={() => setSheet('end')} />
            </>
          }
        >
          <View style={styles.head}>
            <View style={styles.legend}>
              {meal.dishes.map((dish, index) => (
                <View key={dish.id} style={styles.legendItem}>
                  <Dot color={dishColor(index)} />
                  <Text variant="small" color="inkMuted">
                    {dish.title}
                  </Text>
                </View>
              ))}
            </View>
            <Spot name="timeline.ready">
              <Pressable
                role="button"
                aria-label={`${t('meal.readyAt')} ${clockOf(view.readyAt)}`}
                onPress={() => setSheet('time')}
                style={[
                  styles.ready,
                  { backgroundColor: colors.surface, borderColor: colors.line },
                ]}
              >
                <Text variant="small" color="inkMuted">
                  {t('meal.ready')}
                </Text>
                <Text variant="bodyBold">{clockOf(view.readyAt)}</Text>
              </Pressable>
            </Spot>
          </View>
          {finished ? null : <MissingTimes meal={meal} view={view} />}
          <View>
            {view.done.map(({ key, text, startedAt }) => (
              <Row
                key={key}
                time={clockOf(startedAt)}
                color={colors.lineStrong}
                onPress={() => setOpenKey(key)}
              >
                <Text color="inkMuted" numberOfLines={1} style={styles.struck}>
                  {text}
                </Text>
              </Row>
            ))}
            {view.running.map((step) => (
              <RunningRow key={step.key} step={step} onPress={() => setOpenKey(step.key)} />
            ))}
            {finished ? null : (
              <View role="separator" style={styles.now}>
                <Text variant="small" color="accent" style={styles.time}>
                  {isPaused ? t('meal.pause') : clockOf(now)}
                </Text>
                <View style={[styles.nowLine, { backgroundColor: colors.accent }]} />
              </View>
            )}
            {firstDay && firstDay !== dayOf(now) ? (
              <Text variant="label" color="inkMuted" style={styles.day}>
                {formatDayLong(firstDay)}
              </Text>
            ) : null}
            <Spot name="timeline.steps">
              <SortableList
                items={view.planned}
                keyOf={({ key }) => key}
                onMove={move}
                renderItem={(step, handle, index) => (
                  <Row
                    time={clockOf(step.slot.start)}
                    color={dishColor(step.color)}
                    isNext={index === 0}
                    after={handle}
                    onPress={() => setOpenKey(step.key)}
                  >
                    <Text variant={index === 0 ? 'bodyBold' : 'body'} numberOfLines={2}>
                      {step.text}
                    </Text>
                    <Durations step={step} />
                  </Row>
                )}
              />
            </Spot>
            <View style={styles.row}>
              <Text variant="bodyBold" style={styles.time}>
                {clockOf(view.readyAt)}
              </Text>
              <View style={styles.rail}>
                <View style={[styles.end, { borderColor: colors.ink }]} />
              </View>
              <Text variant="listTitle">{t('meal.eat')}</Text>
            </View>
          </View>
          {finished ? <Finished meal={meal} /> : null}
        </Screen>
      </View>
      <View style={[styles.bottom, { borderTopColor: colors.line }]}>
        <Warnings view={view} />
        <View style={styles.buttons}>
          {finished ? (
            <Button
              size="large"
              grow
              kind="primary"
              label={t('meal.end')}
              onPress={() => {
                actions.end();
                goBack('/plan');
              }}
            />
          ) : isPaused ? (
            <Button
              size="large"
              grow
              kind="primary"
              icon="play"
              label={t('meal.resume')}
              onPress={actions.resume}
            />
          ) : (
            <>
              {next ? <NextButton next={next} actions={actions} /> : null}
              <IconButton
                size="large"
                icon="pause"
                label={t('meal.pause')}
                onPress={actions.pause}
              />
            </>
          )}
        </View>
      </View>
      <View style={{ paddingBottom: insets.bottom }}>
        <TimerDock />
      </View>
      <StepSheet
        meal={meal}
        view={view}
        open={openKey}
        onClose={() => setOpenKey(null)}
        actions={actions}
      />
      <Sheet open={sheet === 'time'} onClose={() => setSheet(null)} title={t('meal.readyAt')}>
        <ReadyForm
          meal={meal}
          onSave={(readyAt) => {
            setSheet(null);
            actions.update(changeMeal(meal, meal.dishes, readyAt));
          }}
        />
      </Sheet>
      <Confirm
        open={sheet === 'end'}
        onClose={() => setSheet(null)}
        title={t('meal.endTitle')}
        text={t('meal.endText')}
        action={t('meal.end')}
        onConfirm={() => {
          setSheet(null);
          actions.end();
          goBack('/plan');
        }}
      />
    </View>
  );
}

const Dot = ({ color }: { color: string }) => (
  <View style={[styles.dot, { backgroundColor: color }]} />
);

interface RowProps {
  time: string;
  color: string;
  isNext?: boolean;
  after?: ReactNode;
  onPress: () => void;
  children: ReactNode;
}

function Row({ time, color, isNext, after, onPress, children }: RowProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        role="button"
        onPress={onPress}
        style={({ pressed }) => [styles.press, pressed && styles.pressed]}
      >
        <Text
          variant={isNext ? 'bodyBold' : 'small'}
          color={isNext ? 'ink' : 'inkMuted'}
          style={styles.time}
        >
          {time}
        </Text>
        <View style={styles.rail}>
          <Dot color={color} />
          <View style={[styles.line, { backgroundColor: colors.line }]} />
        </View>
        <View style={styles.text}>{children}</View>
      </Pressable>
      {after}
    </View>
  );
}

function RunningRow({ step, onPress }: { step: MealSlot; onPress: () => void }) {
  const { now } = useTimers();
  const timer = step.timers.find(isCounting) ?? step.timers[0];
  return (
    <Row
      time={clockOf(step.slot.start)}
      color={dishColor(step.color)}
      onPress={onPress}
      after={
        timer ? (
          <Text variant="bodyBold" color="accent" style={styles.clock}>
            {formatClock(remainingSec(timer, now))}
          </Text>
        ) : null
      }
    >
      <Text numberOfLines={3}>{step.text}</Text>
      {timer ? null : <Durations step={step} />}
    </Row>
  );
}

/** Work and waiting with their symbols, as numbers. */
function Durations({ step: { plan } }: { step: MealSlot }) {
  const { t, i18n } = useTranslation();
  const text = (seconds: number) => formatDuration(seconds, i18n.language);
  const work = text(plan.activeSec);
  const isRange = plan.passiveMinSec < plan.passiveSec;
  const wait = isRange
    ? t('meal.fromTo', { from: text(plan.passiveMinSec), to: text(plan.passiveSec) })
    : text(plan.passiveSec);
  return (
    <View style={styles.durations}>
      {plan.activeSec > 0 ? (
        <View role="img" aria-label={t('meal.workFor', { time: work })} style={styles.duration}>
          <Icon name="hand" size={14} color="inkMuted" />
          <Text variant="meta" color="inkMuted">
            {work}
          </Text>
        </View>
      ) : null}
      {plan.passiveSec > 0 ? (
        <View role="img" aria-label={t('meal.waitFor', { time: wait })} style={styles.duration}>
          <Icon name="hourglass" size={14} color="inkMuted" />
          <Text variant="meta" color="inkMuted">
            {wait}
          </Text>
        </View>
      ) : null}
      {plan.isEstimated ? (
        <Text variant="meta" color="warning">
          {t('meal.estimated')}
        </Text>
      ) : null}
    </View>
  );
}

function NextButton({
  next: { kind, step },
  actions,
}: {
  next: NextAction;
  actions: ReturnType<typeof useMealActions>;
}) {
  const { t } = useTranslation();
  const press = {
    start: () => void actions.begin(step),
    timer: () => void actions.beginTimer(step),
    done: () => actions.finish(step.key),
  }[kind];
  const label = {
    start: t('meal.start', { title: step.dish.title }),
    timer: t('meal.timer'),
    done: t('meal.done'),
  }[kind];
  return <Button size="large" grow kind="primary" label={label} onPress={press} />;
}

function Warnings({ view }: { view: MealView }) {
  const { t, i18n } = useTranslation();
  const textOf = (warning: ScheduleWarning): [text: string, time: string] => {
    if (warning.kind === 'late') return [t('meal.late', { time: clockOf(warning.readyAt) }), ''];
    if (warning.kind === 'hold') {
      const title = view.steps.get(warning.key)?.dish.title;
      const time = formatDuration(warning.minutes * 60, i18n.language);
      return [t('meal.hold', { title, time }), ''];
    }
    const { from, to } = warning;
    return [t(`meal.${warning.kind}`), t('meal.fromTo', { from: clockOf(from), to: clockOf(to) })];
  };
  return view.warnings.map((warning, index) => {
    const [text, time] = textOf(warning);
    return (
      <Notice key={index} text={text}>
        {time ? (
          <Text variant="small" color="warningSoftInk">
            {time}
          </Text>
        ) : null}
      </Notice>
    );
  });
}

/** Offers to have the times estimated that the recipes leave open. */
function MissingTimes({ meal, view }: { meal: Meal; view: MealView }) {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const { start, busy, error } = useEstimates();
  const open = [...view.running, ...view.planned].filter(({ plan }) => plan.isEstimated);
  if (open.length === 0 || !features?.can.recipes) return null;
  const dishIds = new Set(open.map(({ dish }) => dish.id));
  return (
    <Notice
      text={
        busy
          ? t('meal.estimating')
          : error
            ? t(aiErrorKey(error))
            : t('meal.noTimes', { count: open.length })
      }
    >
      {busy ? (
        <Spinner color="warningSoftInk" />
      ) : (
        <Button
          label={t(error ? 'common.retry' : 'meal.estimate')}
          onPress={() => void start(meal.dishes.filter(({ id }) => dishIds.has(id)))}
        />
      )}
    </Notice>
  );
}

function Finished({ meal }: { meal: Meal }) {
  const { t } = useTranslation();
  return (
    <Section title={t('meal.finished')}>
      {meal.dishes.map((dish) => (
        <View key={dish.id} style={styles.finished}>
          <Text style={styles.grow}>{dish.title}</Text>
          <Button
            label={t('meal.log')}
            onPress={() =>
              router.push({
                pathname: '/recipe/[id]/log',
                params: { id: dish.recipeId, version: dish.versionId },
              })
            }
          />
        </View>
      ))}
    </Section>
  );
}

function ReadyForm({ meal, onSave }: { meal: Meal; onSave: (readyAt: number) => void }) {
  const { t } = useTranslation();
  const [time, setTime] = useState(() => clockOf(meal.readyAt));
  return (
    <View style={styles.form}>
      <TimeField
        label={t('meal.readyAt')}
        value={time}
        onChange={setTime}
        earlierLabel={t('meal.earlier')}
        laterLabel={t('meal.later')}
      />
      <Button
        size="large"
        kind="primary"
        label={t('common.save')}
        onPress={() => onSave(momentOf(dayOf(meal.readyAt), time))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  grow: { flex: 1 },
  ready: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 44,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  legend: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.lg,
    rowGap: space.xs,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  end: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  press: { flex: 1, flexDirection: 'row' },
  pressed: { opacity: 0.6 },
  time: { minWidth: 56, lineHeight: 24 },
  rail: { width: 28, alignItems: 'center', paddingTop: 7, alignSelf: 'stretch' },
  line: { width: 1, flex: 1, marginTop: 2 },
  text: { flex: 1, gap: 2, paddingBottom: space.md },
  struck: { textDecorationLine: 'line-through' },
  clock: { paddingLeft: space.md, lineHeight: 24 },
  durations: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg },
  duration: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  now: { flexDirection: 'row', alignItems: 'center', marginBottom: space.md },
  day: { paddingBottom: space.sm },
  nowLine: { flex: 1, height: 2 },
  bottom: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: 1,
  },
  buttons: { flexDirection: 'row', gap: space.sm },
  finished: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  form: { gap: space.lg, paddingTop: space.xs },
});
