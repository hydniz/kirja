import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSwallowClick } from '@/lib/use-swallow-click';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Icon, IconButton, ListRow, Sheet, Text, type IconName } from '@/ui';

export interface SwipeAction {
  label: string;
  icon: IconName;
  /** `strong` when left out. */
  tone?: 'strong' | 'danger' | 'positive';
  onPress: () => void;
}

const ACTION_WIDTH = 88;
/** Sideways movement before the row takes over from a press or the list. */
const SLOP = 12;

/** A row that shows quick actions when it is swiped to the left. */
export function SwipeRow({ actions, children }: { actions: SwipeAction[]; children: ReactNode }) {
  const { calm } = useTheme().display;
  if (actions.length === 0) return children;
  if (calm) return <WithMenu actions={actions}>{children}</WithMenu>;
  return (
    <Swiping key={actions.length} actions={actions}>
      {children}
    </Swiping>
  );
}

/** The same actions behind a button, for people who do not swipe. */
function WithMenu({ actions, children }: { actions: SwipeAction[]; children: ReactNode }) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  return (
    <View style={styles.menuRow}>
      <View style={styles.menuContent}>{children}</View>
      <IconButton
        icon="more"
        kind="quiet"
        label={t('common.more')}
        aria-haspopup="dialog"
        onPress={() => setOpen(true)}
      />
      <Sheet open={isOpen} onClose={() => setOpen(false)} title={t('common.more')}>
        {actions.map((action) => (
          <ListRow
            key={action.label}
            icon={action.icon}
            label={action.label}
            onPress={() => {
              setOpen(false);
              action.onPress();
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}

function Swiping({ actions, children }: { actions: SwipeAction[]; children: ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const width = actions.length * ACTION_WIDTH;
  const [isOpen, setOpen] = useState(false);
  // Built once per row. Width only changes with the number of actions, which remounts the row.
  const [responder] = useState(() => createResponder(width, setOpen));
  const { offset, swiped } = responder;
  const row = useRef<ComponentRef<typeof View>>(null);

  useSwallowClick(row, swiped);

  const tones = {
    strong: { backgroundColor: colors.ink, color: 'bg' },
    danger: { backgroundColor: colors.danger, color: 'dangerInk' },
    positive: { backgroundColor: colors.positive, color: 'positiveInk' },
  } as const;
  return (
    <View style={styles.frame}>
      <View style={[styles.actions, { width }]}>
        {actions.map((action) => {
          const { backgroundColor, color } = tones[action.tone ?? 'strong'];
          return (
            <Pressable
              key={action.label}
              role="button"
              aria-label={action.label}
              aria-hidden={!isOpen}
              tabIndex={isOpen ? 0 : -1}
              onPress={() => {
                responder.settle(false);
                action.onPress();
              }}
              style={[styles.action, { backgroundColor }]}
            >
              <Icon name={action.icon} size={22} color={color} />
              <Text variant="small" color={color}>
                {action.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Animated.View
        {...responder.handlers}
        ref={row}
        style={{ backgroundColor: colors.bg, transform: [{ translateX: offset }] }}
      >
        {children}
        {isOpen ? (
          <Pressable
            role="button"
            aria-label={t('common.close')}
            onPress={() => responder.settle(false)}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

/** Drag state lives outside React, the responder reads and writes it while the finger moves. */
function createResponder(width: number, setOpen: (open: boolean) => void) {
  const offset = new Animated.Value(0);
  const swiped = { value: false };
  let resting = 0;
  const settle = (open: boolean) => {
    resting = open ? -width : 0;
    setOpen(open);
    Animated.timing(offset, {
      toValue: resting,
      duration: 180,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };
  const isSideways = (dx: number, dy: number) =>
    Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy) * 2;
  const handlers = PanResponder.create({
    onStartShouldSetPanResponderCapture: () => {
      swiped.value = false;
      return false;
    },
    // Capture, so that the press of the row underneath gives way.
    onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => isSideways(dx, dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      swiped.value = true;
    },
    onPanResponderMove: (_, { dx }) => offset.setValue(Math.min(0, Math.max(-width, resting + dx))),
    onPanResponderRelease: (_, { dx, vx }) => {
      const position = resting + dx;
      settle(vx < -0.5 || (vx <= 0.5 && position < -width / 2));
    },
    onPanResponderTerminate: () => settle(resting !== 0),
  }).panHandlers;
  return { offset, swiped, settle, handlers };
}

const styles = StyleSheet.create({
  menuRow: { flexDirection: 'row', alignItems: 'center' },
  menuContent: { flex: 1 },
  frame: { overflow: 'hidden' },
  actions: { position: 'absolute', top: 0, right: 0, bottom: 0, flexDirection: 'row' },
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
