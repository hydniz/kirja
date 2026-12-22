import type { Timer } from '@kirja/core';
import { Button, HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  buttonStyle,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { addUserInteractionListener, createLiveActivity } from 'expo-widgets';
import i18n from '@/i18n';
import { readPreference, writePreference } from '@/lib/preferences';
import { dishColor } from './colors';
import { extensions } from './store';

interface Countdown {
  id: string;
  label: string;
  color: string;
  startedAt: number;
  endsAt: number;
  done: string;
  buttons: { target: string; label: string }[];
}

const NAME = 'Timers';

/** Runs in the widget, where only the props and the components of @expo/ui exist. */
const countdown = createLiveActivity<Countdown>(NAME, (props, { isStale }) => {
  'widget';
  const range = { lower: new Date(props.startedAt), upper: new Date(props.endsAt) };
  const clock = (size: number, width: number) =>
    isStale ? (
      <Text modifiers={[font({ size, weight: 'semibold' })]}>{props.done}</Text>
    ) : (
      <Text
        timerInterval={range}
        modifiers={[
          font({ size, weight: 'semibold' }),
          monospacedDigit(),
          multilineTextAlignment('trailing'),
          frame({ maxWidth: width, alignment: 'trailing' }),
        ]}
      />
    );
  const label = (
    <Text modifiers={[font({ size: 17, weight: 'medium' }), lineLimit(1)]}>{props.label}</Text>
  );
  const buttons = (
    <HStack spacing={8}>
      {props.buttons.map((button) => (
        <Button
          key={button.target}
          target={button.target}
          label={button.label}
          modifiers={[buttonStyle('bordered')]}
        />
      ))}
    </HStack>
  );
  const bar = <ProgressView timerInterval={range} modifiers={[tint(props.color)]} />;
  return {
    banner: (
      <VStack spacing={8} alignment="leading" modifiers={[padding({ all: 16 })]}>
        <HStack spacing={12}>
          {label}
          <Spacer />
          {clock(28, 140)}
        </HStack>
        {bar}
        {buttons}
      </VStack>
    ),
    compactLeading: (
      <Text modifiers={[font({ size: 14 }), lineLimit(1), foregroundStyle(props.color)]}>
        {props.label}
      </Text>
    ),
    compactTrailing: clock(14, 56),
    minimal: clock(12, 44),
    expandedLeading: label,
    expandedTrailing: clock(24, 110),
    expandedBottom: (
      <VStack spacing={8}>
        {bar}
        {buttons}
      </VStack>
    ),
  };
});

/** Which activity shows which timer and what it was told, kept over restarts of the app. */
const KEY = 'liveActivities';
type Known = Record<string, { activityId: string; shown: string }>;

let queue: Promise<void> = Promise.resolve();

export function show(timers: readonly Timer[]) {
  queue = queue.then(() => apply(timers)).catch(() => undefined);
}

async function apply(timers: readonly Timer[]) {
  const known = JSON.parse(readPreference(KEY) ?? '{}') as Known;
  const instances = new Map(countdown.getInstances().map((item) => [item.getId(), item]));
  const next: Known = {};
  for (const timer of timers) {
    if (timer.endsAt === null) continue;
    const props: Countdown = {
      id: timer.id,
      label: timer.label,
      color: dishColor(timer.colorKey),
      startedAt: timer.endsAt - timer.durationSec * 1000,
      endsAt: timer.endsAt,
      done: i18n.t('timers.done'),
      buttons: extensions.map((minutes) => ({
        target: `${timer.id}:${minutes}`,
        label: i18n.t('timers.plus', { minutes }),
      })),
    };
    const shown = JSON.stringify(props);
    const before = known[timer.id];
    const instance = before && instances.get(before.activityId);
    const end = new Date(timer.endsAt);
    if (instance) {
      if (before.shown !== shown) await instance.update(props, end);
      next[timer.id] = { activityId: before.activityId, shown };
      instances.delete(before.activityId);
      continue;
    }
    try {
      const started = countdown.start(props, 'kirja://', end);
      next[timer.id] = { activityId: started.getId(), shown };
    } catch {
      // Turned off in the system settings, or the app is in the background. The alarm rings anyway.
    }
  }
  for (const instance of instances.values()) await instance.end('immediate');
  writePreference(KEY, JSON.stringify(next));
}

export function listen(run: (timerId: string, minutes: number) => void): () => void {
  const subscription = addUserInteractionListener(({ source, target }) => {
    const [id, minutes] = target.split(':');
    if (source === NAME && id) run(id, Number(minutes));
  });
  return () => subscription.remove();
}
