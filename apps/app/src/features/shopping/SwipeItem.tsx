import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Animated, PanResponder, Platform, StyleSheet, View } from 'react-native';
import { useSwallowClick } from '@/lib/use-swallow-click';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Icon } from '@/ui';

const SLOP = 12;
/** How far a row has to go before letting go counts. */
const DISTANCE = 96;

interface SwipeItemProps {
  /** To the right. */
  onCheck: () => void;
  /** To the left. */
  onRemove: () => void;
  children: ReactNode;
}

/** A row that is checked off with a swipe to the right and removed with one to the left. */
export function SwipeItem(props: SwipeItemProps) {
  // The checkbox and the page of the entry do the same.
  return useTheme().display.calm ? props.children : <Swiping {...props} />;
}

function Swiping({ onCheck, onRemove, children }: SwipeItemProps) {
  const { colors } = useTheme();
  const row = useRef<ComponentRef<typeof View>>(null);
  const [swipe] = useState(createSwipe);
  const { offset, swiped } = swipe;
  const act = useEffectEvent((direction: 1 | -1) => (direction === 1 ? onCheck() : onRemove()));
  useEffect(() => swipe.listen((direction) => act(direction)), [swipe]);
  useSwallowClick(row, swiped);
  const right = offset.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const left = offset.interpolate({
    inputRange: [-1, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  return (
    <View style={styles.frame}>
      <Animated.View
        aria-hidden
        style={[styles.side, styles.check, { backgroundColor: colors.positive, opacity: right }]}
      >
        <Icon name="check" size={22} color="positiveInk" />
      </Animated.View>
      <Animated.View
        aria-hidden
        style={[styles.side, styles.remove, { backgroundColor: colors.accent, opacity: left }]}
      >
        <Icon name="trash" size={22} color="accentInk" />
      </Animated.View>
      <Animated.View
        {...swipe.handlers}
        ref={row}
        style={{ backgroundColor: colors.bg, transform: [{ translateX: offset }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

function createSwipe() {
  const offset = new Animated.Value(0);
  const swiped = { value: false };
  let listener: (direction: 1 | -1) => void = () => undefined;
  const useNativeDriver = Platform.OS !== 'web';
  const back = () =>
    Animated.timing(offset, { toValue: 0, duration: 180, useNativeDriver }).start();
  const handlers = PanResponder.create({
    onStartShouldSetPanResponderCapture: () => {
      swiped.value = false;
      return false;
    },
    onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
      Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy) * 2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      swiped.value = true;
    },
    onPanResponderMove: (_, { dx }) => offset.setValue(dx),
    onPanResponderRelease: (_, { dx }) => {
      back();
      if (Math.abs(dx) >= DISTANCE) listener(dx > 0 ? 1 : -1);
    },
    onPanResponderTerminate: back,
  }).panHandlers;
  return {
    offset,
    swiped,
    handlers,
    listen(next: typeof listener) {
      listener = next;
      return () => {
        listener = () => undefined;
      };
    },
  };
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  side: { ...StyleSheet.absoluteFill, justifyContent: 'center', paddingHorizontal: space.xl },
  check: { alignItems: 'flex-start' },
  remove: { alignItems: 'flex-end' },
});
