import { useEffect, useState } from 'react';
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Text } from './Text';

const THUMB = 28;
const BARS = 48;

interface RangeSliderProps {
  /** Names the control for screen readers. */
  label: string;
  /** Number of stops, the handles sit on stop 0 to stops - 1. */
  stops: number;
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  /** Text of a stop, for the handles and screen readers. */
  textOf: (stop: number) => string;
  /** One count per gap between two stops, drawn as bars above the track. */
  counts?: readonly number[];
}

/** Two handles for a lower and an upper bound, with how many items fall in between. */
export function RangeSlider({
  label,
  stops,
  low,
  high,
  onChange,
  textOf,
  counts,
}: RangeSliderProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const last = stops - 1;
  const xOf = (stop: number) => (width * stop) / last;
  const most = Math.max(1, ...(counts ?? []));
  return (
    <View style={styles.box}>
      {counts ? (
        <View style={styles.bars} aria-hidden>
          {counts.map((count, index) => {
            const inside = index >= low && index < high;
            return (
              <View key={index} style={styles.slot}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: count === 0 ? 2 : Math.max(4, (count / most) * BARS),
                      backgroundColor: inside ? colors.ink : colors.line,
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>
      ) : null}
      <View
        style={styles.trackArea}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      >
        <View style={[styles.track, { backgroundColor: colors.line }]} />
        <View
          style={[
            styles.track,
            styles.chosen,
            { left: xOf(low), width: xOf(high) - xOf(low), backgroundColor: colors.ink },
          ]}
        />
        {width > 0 ? (
          <>
            <Thumb
              label={`${label}, ${textOf(low)}`}
              value={low}
              min={0}
              max={high - 1}
              x={xOf(low)}
              width={width}
              last={last}
              text={textOf(low)}
              onChange={(value) => onChange(value, high)}
            />
            <Thumb
              label={`${label}, ${textOf(high)}`}
              value={high}
              min={low + 1}
              max={last}
              x={xOf(high)}
              width={width}
              last={last}
              text={textOf(high)}
              onChange={(value) => onChange(low, value)}
            />
          </>
        ) : null}
      </View>
      <View style={styles.ends}>
        <Text variant="meta" color="inkMuted">
          {textOf(0)}
        </Text>
        <Text variant="meta" color="inkMuted">
          {textOf(last)}
        </Text>
      </View>
    </View>
  );
}

interface ThumbProps {
  label: string;
  value: number;
  min: number;
  max: number;
  x: number;
  width: number;
  last: number;
  text: string;
  onChange: (value: number) => void;
}

function Thumb(props: ThumbProps) {
  const { colors } = useTheme();
  const { value, min, max, x, label, text } = props;
  const [drag] = useState(() => createDrag(props));
  useEffect(() => drag.update(props));
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next !== value) props.onChange(next);
  };
  return (
    <View
      role="slider"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={text}
      focusable
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) =>
        step(nativeEvent.actionName === 'increment' ? 1 : -1)
      }
      // @ts-expect-error onKeyDown exists on the web only
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') step(1);
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') step(-1);
        else return;
        event.preventDefault();
      }}
      {...drag.responder.panHandlers}
      style={[
        styles.thumb,
        { left: x - THUMB / 2, backgroundColor: colors.surface, borderColor: colors.ink },
      ]}
    />
  );
}

/** The responder is made once and reads the newest props, a drag outlives many renders. */
function createDrag(initial: ThumbProps) {
  let current = initial;
  let start = 0;
  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      start = current.x;
    },
    onPanResponderMove: (_, { dx }) => {
      const { width, last, min, max, value, onChange } = current;
      const stop = Math.round(((start + dx) / width) * last);
      const next = Math.min(max, Math.max(min, stop));
      if (next !== value) onChange(next);
    },
  });
  return {
    responder,
    update: (props: ThumbProps) => {
      current = props;
    },
  };
}

const styles = StyleSheet.create({
  box: { gap: space.xs, paddingHorizontal: THUMB / 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: BARS, gap: 2 },
  slot: { flex: 1, justifyContent: 'flex-end' },
  bar: { borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  trackArea: { height: THUMB + 8, justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2 },
  chosen: { right: undefined },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 2,
    cursor: 'pointer',
  },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -THUMB / 2 },
});
