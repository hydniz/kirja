import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type PanResponderInstance,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { isWeb } from '@/lib/platform';
import { CLOSER, FITTED, moved, zoomedTo, type ZoomView } from './zoom-view';

const DOUBLE_TAP_MS = 300;
/** A finger that moved less than this only tapped. */
const SLOP = 10;

interface ZoomProps {
  /** The photo in front. The others go back to their normal size. */
  isActive: boolean;
  /** Tells whether the photo is enlarged, then swiping moves it instead of turning the page. */
  onZoomed: (isZoomed: boolean) => void;
  children: ReactNode;
}

/** Enlarges a photo with two fingers, a double tap, the mouse wheel or the keys + and -. */
export function Zoom({ isActive, onZoomed, children }: ZoomProps) {
  const reducedMotion = useReducedMotion();
  const [zoom] = useState(createZoom);
  const [isZoomed, setZoomed] = useState(false);
  const area = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    zoom.follow(reducedMotion, (value) => {
      setZoomed(value);
      onZoomed(value);
    });
  });
  useEffect(() => {
    if (!isActive) zoom.show(FITTED, false);
  }, [isActive, zoom]);

  useEffect(() => {
    if (!isWeb) return;
    const element = area.current as unknown as HTMLElement;
    const onWheel = (event: WheelEvent) => {
      // Sideways the wheel turns pages.
      const isSideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (isSideways && zoom.view.scale === 1) return;
      event.preventDefault();
      const box = element.getBoundingClientRect();
      const at = { x: event.clientX - box.left, y: event.clientY - box.top };
      // Two fingers on a touchpad arrive as a wheel with ctrl and in small steps.
      const speed = event.ctrlKey ? 0.01 : 0.002;
      const scale = zoom.view.scale * Math.exp(-event.deltaY * speed);
      zoom.show(zoomedTo(zoom.view, scale, at, zoom.room), false);
    };
    // The browser would enlarge the whole page or scroll to the next photo.
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 1 || zoom.view.scale > 1) event.preventDefault();
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('touchmove', onTouchMove);
    };
  }, [zoom]);

  useEffect(() => {
    if (!isWeb || !isActive) return;
    const onKey = (event: KeyboardEvent) => {
      const factor = { '+': 1.5, '=': 1.5, '-': 1 / 1.5 }[event.key];
      if (!factor || event.ctrlKey || event.metaKey) return;
      const { width, height } = zoom.room;
      const middle = { x: width / 2, y: height / 2 };
      zoom.show(zoomedTo(zoom.view, zoom.view.scale * factor, middle, zoom.room), true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom, isActive]);

  return (
    <View
      ref={area}
      {...zoom.responder.panHandlers}
      onLayout={({ nativeEvent }) => {
        zoom.measure(nativeEvent.layout);
      }}
      style={[styles.area, (isZoomed ? styles.free : styles.sideways) as object]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.fill,
          { transform: [{ translateX: zoom.x }, { translateY: zoom.y }, { scale: zoom.scale }] },
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

interface ZoomControl {
  x: Animated.Value;
  y: Animated.Value;
  scale: Animated.Value;
  view: ZoomView;
  room: { width: number; height: number };
  follow: (withoutMotion: boolean, onZoomed: (isZoomed: boolean) => void) => void;
  measure: (room: { width: number; height: number }) => void;
  show: (next: ZoomView, animated: boolean) => void;
  responder: PanResponderInstance;
}

/** Lives as long as the photo and is moved without drawing the page again. */
function createZoom(): ZoomControl {
  const x = new Animated.Value(0);
  const y = new Animated.Value(0);
  const scale = new Animated.Value(1);
  let lastTap = { time: 0, x: 0, y: 0 };
  /** Where the fingers were and how far apart, at the last movement. */
  let last: Touch | null = null;
  let start = { x: 0, y: 0, isTap: false };
  let isStill = false;
  let onZoomed: (isZoomed: boolean) => void = () => undefined;

  const zoom: ZoomControl = {
    x,
    y,
    scale,
    view: FITTED,
    room: { width: 0, height: 0 },
    follow(withoutMotion, listener) {
      isStill = withoutMotion;
      onZoomed = listener;
    },
    measure({ width, height }) {
      zoom.room = { width, height };
    },
    show(next, animated) {
      const wasZoomed = zoom.view.scale > 1;
      zoom.view = next;
      if (wasZoomed !== next.scale > 1) onZoomed(next.scale > 1);
      const values = [
        [x, next.x],
        [y, next.y],
        [scale, next.scale],
      ] as const;
      if (!animated || isStill) {
        for (const [value, to] of values) value.setValue(to);
        return;
      }
      Animated.parallel(
        values.map(([value, toValue]) =>
          Animated.timing(value, {
            toValue,
            duration: 180,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: !isWeb,
          }),
        ),
      ).start();
    },
    responder: PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => nativeEvent.touches.length > 1,
      onMoveShouldSetPanResponder: () => zoom.view.scale > 1,
      onMoveShouldSetPanResponderCapture: ({ nativeEvent }) => nativeEvent.touches.length > 1,
      // While the photo fits, the pages may be swiped.
      onPanResponderTerminationRequest: () => zoom.view.scale === 1 && (last?.distance ?? 0) === 0,
      onPanResponderGrant: (event) => {
        last = touchOf(event);
        start = { x: last.x, y: last.y, isTap: true };
      },
      onPanResponderMove: (event) => {
        const now = touchOf(event);
        if (Math.hypot(now.x - start.x, now.y - start.y) > SLOP || now.distance > 0) {
          start.isTap = false;
        }
        // A finger more or less moves the middle, the photo must not jump along.
        if (last && last.distance > 0 === now.distance > 0) {
          let { view } = zoom;
          if (now.distance > 0) {
            const { left, top } = last;
            const at = { x: last.x - left, y: last.y - top };
            view = zoomedTo(view, (view.scale * now.distance) / last.distance, at, zoom.room);
          }
          if (view.scale > 1) {
            view = moved(view, { x: now.x - last.x, y: now.y - last.y }, zoom.room);
          }
          zoom.show(view, false);
        }
        last = { ...now, left: last?.left ?? now.left, top: last?.top ?? now.top };
      },
      onPanResponderRelease: () => {
        const { x: atX, y: atY } = start;
        if (!start.isTap || !last) return;
        const now = Date.now();
        const isDouble =
          now - lastTap.time < DOUBLE_TAP_MS &&
          Math.hypot(lastTap.x - atX, lastTap.y - atY) < SLOP * 3;
        lastTap = { time: isDouble ? 0 : now, x: atX, y: atY };
        if (!isDouble) return;
        const at = { x: atX - last.left, y: atY - last.top };
        zoom.show(zoom.view.scale > 1 ? FITTED : zoomedTo(zoom.view, CLOSER, at, zoom.room), true);
      },
    }),
  };
  return zoom;
}

interface Touch {
  /** The middle of the fingers on the screen. */
  x: number;
  y: number;
  /** Between two fingers, 0 for one. */
  distance: number;
  /** Where the view is on the screen. */
  left: number;
  top: number;
}

function touchOf({ nativeEvent }: GestureResponderEvent): Touch {
  const { touches, pageX, pageY, locationX, locationY } = nativeEvent;
  const origin = { left: pageX - locationX, top: pageY - locationY };
  const [a, b] = touches;
  if (!a || !b) return { x: pageX, y: pageY, distance: 0, ...origin };
  return {
    x: (a.pageX + b.pageX) / 2,
    y: (a.pageY + b.pageY) / 2,
    distance: Math.max(1, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)),
    ...origin,
  };
}

const styles = StyleSheet.create({
  area: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
  sideways: { touchAction: 'pan-x' } as object,
  free: { touchAction: 'none', cursor: 'grab', userSelect: 'none' } as object,
});
