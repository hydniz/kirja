import {
  extend,
  formatClock,
  isRinging,
  offersQuickExtend,
  pause,
  progress,
  remainingSec,
  restart,
  resume,
  type Timer,
} from '@kirja/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, IconButton, Text } from '@/ui';
import { dishColor } from './colors';
import { useTimers } from './TimerProvider';

/**
 * Running timers on every screen: the next one to finish large, the others compact.
 * `wide` lays it out for the sidebar.
 */
export function TimerDock({ wide = false }: { wide?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { timers, now, focusedId, focus } = useTimers();
  if (timers.length === 0) return null;
  const focused = timers.find((timer) => timer.id === focusedId) ?? timers[0]!;
  const others = timers.filter((timer) => timer !== focused);
  return (
    <View
      role="region"
      aria-label={t('timers.title')}
      style={[
        styles.dock,
        wide ? styles.dockWide : { borderTopColor: colors.line, backgroundColor: colors.surface },
        wide && { borderColor: colors.line, backgroundColor: colors.surface },
      ]}
    >
      <TimerCard timer={focused} now={now} wide={wide} />
      {others.length > 0 ? (
        <ScrollView
          horizontal={!wide}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.others, wide && styles.othersWide]}
        >
          {others.map((timer) => (
            <Pressable
              key={timer.id}
              role="button"
              aria-label={`${timer.label} ${formatClock(remainingSec(timer, now))}`}
              onPress={() => focus(timer.id)}
              style={[
                styles.compact,
                {
                  borderColor: isRinging(timer, now) ? colors.accent : colors.line,
                  backgroundColor: colors.bg,
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: dishColor(timer.colorKey) }]} />
              <Text variant="small" numberOfLines={1} style={styles.compactLabel}>
                {timer.label}
              </Text>
              <Text variant="small" style={styles.digits}>
                {timer.state === 'paused' || !isRinging(timer, now)
                  ? formatClock(remainingSec(timer, now))
                  : t('timers.ready')}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

function TimerCard({ timer, now, wide }: { timer: Timer; now: number; wide: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { change, dismiss } = useTimers();
  const ringing = isRinging(timer, now);
  const paused = timer.state === 'paused';
  const quick = offersQuickExtend(timer, now);
  const share = progress(timer, now);
  const lower =
    timer.rangeMinSec !== null && timer.durationSec > 0
      ? timer.rangeMinSec / timer.durationSec
      : null;
  const clock = (
    <Text
      variant={wide ? 'title' : 'heading'}
      color={ringing ? 'accent' : 'ink'}
      role="timer"
      style={styles.digits}
      aria-live={ringing ? 'assertive' : 'off'}
    >
      {ringing ? t('timers.ready') : formatClock(remainingSec(timer, now))}
    </Text>
  );
  const head = (
    <View style={styles.head}>
      {timer.recipeId ? (
        <Pressable
          role="link"
          aria-label={t('timers.toStep', { name: timer.label })}
          onPress={() => openStep(timer)}
          style={[styles.label, styles.head]}
        >
          <View style={[styles.dot, { backgroundColor: dishColor(timer.colorKey) }]} />
          <Text variant="bodyBold" numberOfLines={wide ? 2 : 1} style={styles.link}>
            {timer.label}
          </Text>
        </Pressable>
      ) : (
        <>
          <View style={[styles.dot, { backgroundColor: dishColor(timer.colorKey) }]} />
          <Text variant="bodyBold" numberOfLines={wide ? 2 : 1} style={styles.label}>
            {timer.label}
          </Text>
        </>
      )}
      {wide ? null : clock}
      <IconButton
        icon="close"
        kind="quiet"
        label={t('timers.dismiss')}
        caption={t('common.stop')}
        onPress={() => dismiss(timer)}
      />
    </View>
  );
  const track = (
    <View style={[styles.track, { backgroundColor: colors.line }]}>
      <View
        style={[
          styles.fill,
          { width: `${share * 100}%`, backgroundColor: ringing ? colors.accent : colors.ink },
        ]}
      />
      {lower !== null ? (
        <View
          style={[styles.tick, { left: `${lower * 100}%`, backgroundColor: colors.inkMuted }]}
        />
      ) : null}
    </View>
  );
  const pauseLabel = t(paused ? 'timers.resume' : 'timers.pause');
  if (wide) {
    // The sidebar is narrow: symbols with names for screen readers instead of words.
    return (
      <View style={styles.card}>
        {head}
        {clock}
        {track}
        <View style={styles.actions}>
          {ringing ? null : (
            <IconButton
              icon={paused ? 'play' : 'pause'}
              label={pauseLabel}
              onPress={() => change(timer, paused ? resume : pause)}
            />
          )}
          {(quick ? [1, 2, 5] : [1]).map((minutes) => (
            <Button
              key={minutes}
              grow
              kind={ringing ? 'strong' : 'outline'}
              label={`+${minutes}`}
              aria-label={t('timers.extend', { count: minutes })}
              onPress={() => change(timer, (current, at) => extend(current, minutes, at))}
            />
          ))}
          {ringing ? null : (
            <IconButton
              icon="restart"
              label={t('timers.restart')}
              onPress={() => change(timer, restart)}
            />
          )}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.card}>
      {head}
      {track}
      <View style={styles.actions}>
        {ringing ? null : (
          <Button
            grow
            icon={paused ? 'forward' : undefined}
            label={pauseLabel}
            onPress={() => change(timer, paused ? resume : pause)}
          />
        )}
        {quick ? (
          [1, 2, 5].map((minutes) => (
            <Button
              key={minutes}
              grow
              kind={ringing ? 'strong' : 'outline'}
              label={`+${minutes}`}
              aria-label={t('timers.extend', { count: minutes })}
              onPress={() => change(timer, (current, at) => extend(current, minutes, at))}
            />
          ))
        ) : (
          <Button
            grow
            label={t('timers.plusOne')}
            onPress={() => change(timer, (current, at) => extend(current, 1, at))}
          />
        )}
        {ringing ? null : (
          <Button grow label={t('timers.restart')} onPress={() => change(timer, restart)} />
        )}
      </View>
    </View>
  );
}

/** Cook mode of the recipe, at the step the timer was started from. */
function openStep(timer: Timer) {
  if (!timer.recipeId) return;
  router.navigate({
    pathname: '/cook/[id]',
    params: { id: timer.recipeId, step: timer.stepId ?? '', at: String(Date.now()) },
  });
}

const styles = StyleSheet.create({
  link: { flexShrink: 1, textDecorationLine: 'underline' },
  dock: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: 1,
  },
  dockWide: {
    borderTopWidth: 0,
    borderWidth: 1,
    borderRadius: radius.sheet,
    paddingHorizontal: space.md,
  },
  card: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  label: { flex: 1 },
  digits: { fontVariant: ['tabular-nums'] },
  dot: { width: 10, height: 10, borderRadius: 5 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
  tick: { position: 'absolute', top: 0, width: 2, height: 4 },
  actions: { flexDirection: 'row', gap: space.sm },
  others: { gap: space.sm },
  othersWide: { flexDirection: 'column' },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: space.md,
    minHeight: 40,
  },
  compactLabel: { flexShrink: 1, maxWidth: 140 },
});
