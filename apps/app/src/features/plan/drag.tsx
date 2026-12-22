import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, PanResponder, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Icon, Text } from '@/ui';

/** Dragging dishes onto days, on screens with room for it. Sheets do the same without dragging. */

export interface Dragged {
  kind: 'entry' | 'recipe';
  id: string;
  title: string;
}
type Zone = ComponentRef<typeof View>;
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface DragState {
  item: Dragged | null;
  over: string | null;
}

const measure = (view: Zone) =>
  new Promise<Box>((resolve) =>
    view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })),
  );

/** Positions live outside React, so that following the finger does not render the plan. */
class DragController {
  readonly position = new Animated.ValueXY();
  private onDrop: (item: Dragged, zone: string) => void = () => undefined;
  private root: Zone | null = null;
  private readonly zones = new Map<string, Zone>();
  private boxes = new Map<string, Box>();
  private origin: Box = { x: 0, y: 0, width: 0, height: 0 };
  private state: DragState = { item: null, over: null };
  private readonly listeners = new Set<() => void>();

  readonly read = () => this.state;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  /** `root` is what positions are measured from. */
  connect(root: Zone | null, onDrop: (item: Dragged, zone: string) => void) {
    this.root = root;
    this.onDrop = onDrop;
  }

  setZone(id: string, view: Zone | null) {
    if (view) this.zones.set(id, view);
    else this.zones.delete(id);
  }

  start(item: Dragged, x: number, y: number) {
    this.boxes = new Map();
    if (this.root) void measure(this.root).then((box) => (this.origin = box));
    for (const [id, view] of this.zones) void measure(view).then((box) => this.boxes.set(id, box));
    this.position.setValue({ x: x - this.origin.x, y: y - this.origin.y });
    this.set({ item, over: null });
  }

  move(x: number, y: number) {
    this.position.setValue({ x: x - this.origin.x, y: y - this.origin.y });
    const over =
      [...this.boxes].find(
        ([, box]) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height,
      )?.[0] ?? null;
    if (over !== this.state.over) this.set({ ...this.state, over });
  }

  end(isDropped: boolean) {
    const { item, over } = this.state;
    this.set({ item: null, over: null });
    if (isDropped && item && over) this.onDrop(item, over);
  }

  private set(state: DragState) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}

const DragContext = createContext<DragController | null>(null);

export function DragBoard({
  onDrop,
  children,
}: {
  onDrop: (item: Dragged, zone: string) => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const [controller] = useState(() => new DragController());
  const root = useRef<Zone>(null);
  const drop = useEffectEvent(onDrop);
  useEffect(() => {
    controller.connect(root.current, (item, zone) => drop(item, zone));
  }, [controller]);
  const { item } = useSyncExternalStore(controller.subscribe, controller.read, controller.read);
  return (
    <DragContext value={controller}>
      <View ref={root} style={styles.board}>
        {children}
        {item ? (
          <Animated.View
            pointerEvents="none"
            aria-hidden
            style={[
              styles.ghost,
              { backgroundColor: colors.ink },
              { transform: controller.position.getTranslateTransform() },
            ]}
          >
            <Text color="bg" numberOfLines={1}>
              {item.title}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </DragContext>
  );
}

/** A place dishes can be dropped on. */
export function DropZone({
  id,
  style,
  children,
}: {
  id: string;
  style?: ViewStyle;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const controller = use(DragContext);
  const view = useRef<Zone>(null);
  useEffect(() => {
    controller?.setZone(id, view.current);
    return () => controller?.setZone(id, null);
  }, [controller, id]);
  const isOver = useSyncExternalStore(
    controller?.subscribe ?? never,
    () => controller?.read().over === id,
    () => false,
  );
  return (
    <View ref={view} style={[style, isOver && { backgroundColor: colors.chip }]}>
      {children}
    </View>
  );
}
const never = () => () => undefined;

/** The part of a row a dish is dragged by. */
export function DragHandle({ item }: { item: Dragged }) {
  const { t } = useTranslation();
  const controller = use(DragContext);
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_, { x0, y0 }) => controller?.start(item, x0, y0),
      onPanResponderMove: (_, { moveX, moveY }) => controller?.move(moveX, moveY),
      onPanResponderRelease: () => controller?.end(true),
      onPanResponderTerminate: () => controller?.end(false),
    }),
  );
  return (
    <View
      {...responder.panHandlers}
      aria-label={`${t('common.move')} ${item.title}`}
      style={styles.handle}
    >
      <Icon name="grip" size={18} color="inkMuted" />
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flex: 1 },
  ghost: {
    position: 'absolute',
    left: 12,
    top: -20,
    maxWidth: 260,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
  },
  handle: {
    width: 32,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'grab' as 'pointer',
    userSelect: 'none',
  },
});
