import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from './Button';
import { Text } from './Text';

const SHOWN_FOR = 6000;

export interface Undo {
  message: string;
  undo: () => void;
}

interface UndoBarProps {
  /** Null hides the bar. A new value starts the time again. */
  undo: Undo | null;
  undoLabel: string;
  onDone: () => void;
}

/** Tells what just happened and takes it back on request. Waits when someone asked for more time. */
export function UndoBar({ undo, undoLabel, onDone }: UndoBarProps) {
  const { t } = useTranslation();
  const { colors, display } = useTheme();
  const { calm } = display;
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!undo || calm) return;
    const timer = setTimeout(onDone, SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [undo, onDone, calm]);
  return (
    <View role="status" aria-live="polite" pointerEvents="box-none" style={styles.place}>
      {undo ? (
        <View
          style={[
            styles.bar,
            { backgroundColor: colors.ink, marginBottom: insets.bottom + space.md },
          ]}
        >
          <Text color="bg" style={styles.message}>
            {undo.message}
          </Text>
          <Button
            kind="inverse"
            label={undoLabel}
            onPress={() => {
              undo.undo();
              onDone();
            }}
          />
          {calm ? <Button kind="inverse" label={t('common.close')} onPress={onDone} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    width: '100%',
    maxWidth: 480,
    paddingLeft: space.lg,
    paddingRight: space.xs,
    paddingVertical: space.xs,
    borderRadius: radius.sheet,
  },
  message: { flex: 1 },
});
