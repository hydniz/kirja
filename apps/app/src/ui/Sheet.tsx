import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { useOpenDialog } from '@/lib/open-dialogs';
import { isWeb } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { IconButton } from './Button';
import { useWideLayout } from './useWideLayout';
import { Text } from './Text';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Next to the title. */
  action?: ReactNode;
  /** For questions, whose own buttons are the ways out. */
  isQuestion?: boolean;
  children: ReactNode;
}

/** Slides up from the bottom on phones and sits centered on wide screens. */
export function Sheet({ open, onClose, title, action, isQuestion, children }: SheetProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWideLayout();
  useOpenDialog(open);
  const reducedMotion = useReducedMotion();
  const { offset, handlers } = usePullDown(open, onClose);
  return (
    <Modal
      visible={open}
      transparent
      animationType={reducedMotion ? 'none' : wide ? 'fade' : 'slide'}
      onRequestClose={onClose}
      aria-label={title}
    >
      <View style={[styles.root, wide && styles.rootWide]}>
        <Pressable
          // The same as the button in the corner, so nobody has to hear or reach it twice.
          aria-hidden={!isQuestion}
          tabIndex={-1}
          aria-label={t('common.close')}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
        />
        <Animated.View
          // In the browser the modal around it is the dialog.
          role={isWeb ? undefined : 'dialog'}
          aria-label={isWeb ? undefined : title}
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: insets.bottom + space.xl },
            wide ? styles.sheetWide : { transform: [{ translateY: offset }] },
          ]}
        >
          <View {...(wide ? {} : handlers)} style={[styles.top, wide ? null : styles.pull]}>
            {wide ? null : <View style={[styles.grip, { backgroundColor: colors.lineStrong }]} />}
            <View style={styles.header}>
              <Text variant="heading" style={styles.title}>
                {title}
              </Text>
              {action}
              {isQuestion ? null : (
                <View style={styles.close}>
                  <IconButton
                    icon="close"
                    kind="quiet"
                    label={t('common.close')}
                    onPress={onClose}
                  />
                </View>
              )}
            </View>
          </View>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** How far the sheet has to be pulled before it closes. */
const FAR = 90;
/** Movement before a pull takes over from a tap on a button. */
const SLOP = 8;

/** Closes the sheet when it is pulled down by its top. */
function usePullDown(open: boolean, onClose: () => void) {
  const [pull] = useState(createPull);
  useEffect(() => pull.whenFar(onClose), [pull, onClose]);
  useEffect(() => {
    if (open) pull.offset.setValue(0);
  }, [open, pull]);
  return pull;
}

/** Lives outside React, the responder reads and writes it while the finger moves. */
function createPull() {
  let close = () => {};
  const offset = new Animated.Value(0);
  const back = () =>
    Animated.timing(offset, {
      toValue: 0,
      duration: 160,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  const { panHandlers: handlers } = PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) => dy > SLOP && dy > Math.abs(dx),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, { dy }) => offset.setValue(Math.max(0, dy)),
    onPanResponderRelease: (_, { dy, vy }) =>
      dy > FAR || (dy > SLOP && vy > 0.6) ? close() : back(),
    onPanResponderTerminate: back,
  });
  const whenFar = (action: () => void) => {
    close = action;
  };
  return { offset, handlers, whenFar };
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  rootWide: { justifyContent: 'center', alignItems: 'center' },
  sheet: {
    maxHeight: '88%',
    gap: space.sm,
    paddingTop: 10,
    paddingHorizontal: space.xl,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  sheetWide: { width: 480, paddingTop: space.xl, borderRadius: radius.sheet },
  top: { gap: space.sm },
  // The page behind must not scroll along.
  pull: { touchAction: 'none' } as object,
  // The cross sits at the edge of the content like the buttons below it.
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 40 },
  title: { flex: 1 },
  close: { marginRight: -11 },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
});
