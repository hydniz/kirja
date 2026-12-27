import { useLayoutEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { runOnJS } from 'react-native-worklets';
import { useTheme } from '@/theme/theme';
import { Icon } from './Icon';

export interface SortableListProps<T> {
  items: readonly T[];
  keyOf: (item: T) => string;
  /** `handle` is the part the row is dragged by. */
  renderItem: (item: T, handle: ReactNode, index: number) => ReactNode;
  onMove: (from: number, to: number) => void;
}

interface Drag {
  key: string;
  from: number;
  offset: number;
}

export const moveItem = <T,>(items: readonly T[], from: number, to: number): T[] => {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/** A vertical list whose rows can be dragged into another order, also with the keyboard. */
export function SortableList<T>({ items, keyOf, renderItem, onMove }: SortableListProps<T>) {
  const heights = useSharedValue<Record<string, number>>({});
  const drag = useSharedValue<Drag | null>(null);
  const keys = items.map(keyOf);
  const order = keys.join('\n');
  // The dropped row stays where it is until the list has its new order.
  useLayoutEffect(() => drag.set(null), [order, drag]);
  return (
    <View>
      {items.map((item, index) => (
        <SortableRow
          key={keys[index]}
          id={keys[index]!}
          index={index}
          keys={keys}
          heights={heights}
          drag={drag}
          onMove={onMove}
          render={(handle) => renderItem(item, handle, index)}
        />
      ))}
    </View>
  );
}

interface RowProps {
  id: string;
  index: number;
  keys: string[];
  heights: SharedValue<Record<string, number>>;
  drag: SharedValue<Drag | null>;
  onMove: (from: number, to: number) => void;
  render: (handle: ReactNode) => ReactNode;
}

/** Where a row would land: it passes a neighbor once it covers half of it. */
function targetOf(drag: Drag, keys: string[], heights: Record<string, number>): number {
  'worklet';
  let rest = drag.offset;
  let target = drag.from;
  while (rest > 0 && target < keys.length - 1) {
    const next = heights[keys[target + 1]!] ?? 0;
    if (rest < next / 2) break;
    rest -= next;
    target += 1;
  }
  while (rest < 0 && target > 0) {
    const next = heights[keys[target - 1]!] ?? 0;
    if (-rest < next / 2) break;
    rest += next;
    target -= 1;
  }
  return target;
}

function SortableRow({ id, index, keys, heights, drag, onMove, render }: RowProps) {
  const { t } = useTranslation();
  const { colors, display } = useTheme();
  const pan = usePanGesture({
    onActivate: () => {
      'worklet';
      drag.set({ key: id, from: index, offset: 0 });
    },
    onUpdate: (event) => {
      'worklet';
      drag.set({ key: id, from: index, offset: event.translationY });
    },
    onDeactivate: () => {
      'worklet';
      const current = drag.get();
      if (!current) return;
      const target = targetOf(current, keys, heights.get());
      if (target === index) drag.set(null);
      else runOnJS(onMove)(index, target);
    },
  });
  const animated = useAnimatedStyle(() => {
    const current = drag.get();
    if (!current) return { transform: [{ translateY: 0 }], zIndex: 0 };
    if (current.key === id) {
      return { transform: [{ translateY: current.offset }], zIndex: 1 };
    }
    const target = targetOf(current, keys, heights.get());
    const height = heights.get()[current.key] ?? 0;
    const isPassed =
      index > current.from ? index <= target : index >= target && index < current.from;
    const shift = isPassed ? (index > current.from ? -height : height) : 0;
    return { transform: [{ translateY: shift }], zIndex: 0 };
  });

  const step = (delta: number) => {
    const target = index + delta;
    if (target >= 0 && target < keys.length) onMove(index, target);
  };
  const keyboard = {
    tabIndex: 0,
    onKeyDown: (event: { key: string; preventDefault: () => void }) => {
      const delta = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!delta) return;
      event.preventDefault();
      step(delta);
    },
  } as unknown as ViewProps;

  const handle = display.calm ? (
    <View style={styles.steps}>
      {([-1, 1] as const).map((delta) => {
        const isEnd = index + delta < 0 || index + delta >= keys.length;
        return (
          <Pressable
            key={delta}
            role="button"
            aria-label={t(delta < 0 ? 'common.moveUp' : 'common.moveDown')}
            disabled={isEnd}
            onPress={() => step(delta)}
            style={[styles.step, delta < 0 && styles.up, isEnd && styles.end]}
          >
            <Icon name="chevronDown" size={22} />
          </Pressable>
        );
      })}
    </View>
  ) : (
    <GestureDetector gesture={pan}>
      <View
        {...keyboard}
        role="button"
        aria-label={t('common.move')}
        accessibilityActions={[
          { name: 'decrement', label: t('common.moveUp') },
          { name: 'increment', label: t('common.moveDown') },
        ]}
        onAccessibilityAction={({ nativeEvent }) =>
          step(nativeEvent.actionName === 'increment' ? 1 : -1)
        }
        style={styles.handle}
      >
        <Icon name="grip" size={18} color="inkMuted" />
      </View>
    </GestureDetector>
  );
  return (
    <Animated.View
      onLayout={({ nativeEvent }) =>
        heights.set({ ...heights.get(), [id]: nativeEvent.layout.height })
      }
      style={[{ backgroundColor: colors.bg }, animated]}
    >
      {render(handle)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row' },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  up: { transform: [{ rotate: '180deg' }] },
  end: { opacity: 0.3 },
  handle: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'grab' as 'pointer',
  },
});
