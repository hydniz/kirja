import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { isWeb } from '@/lib/platform';
import { IconButton, useWideLayout } from '@/ui';

interface PagerProps {
  count: number;
  /** Page shown first. */
  initial?: number;
  onChange?: (index: number) => void;
  renderPage: (index: number, width: number) => ReactNode;
  /** Arrow keys turn pages, for the full screen view. */
  keyboard?: boolean;
  /** Swiping belongs to the page, for example while a photo is enlarged. */
  isLocked?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Pages to swipe through, with buttons where people use a mouse. */
export function Pager({
  count,
  initial = 0,
  onChange,
  renderPage,
  keyboard,
  isLocked = false,
  style,
}: PagerProps) {
  const { t } = useTranslation();
  const wide = useWideLayout();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(initial);

  const show = (next: number) => {
    if (next === index || next < 0 || next >= count) return;
    setIndex(next);
    onChange?.(next);
  };
  const turn = (delta: number) => {
    const next = index + delta;
    if (next >= 0 && next < count) scroll.current?.scrollTo({ x: next * width, animated: true });
  };

  useEffect(() => {
    if (!isWeb || !keyboard) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') turn(-1);
      if (event.key === 'ArrowRight') turn(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // The first position is only known once the width is.
  useEffect(() => {
    if (width > 0) scroll.current?.scrollTo({ x: initial * width, animated: false });
  }, [width, initial]);

  return (
    <View style={style} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        scrollEnabled={!isLocked}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => {
          if (width > 0) show(Math.round(nativeEvent.contentOffset.x / width));
        }}
        style={styles.fill}
      >
        {width === 0
          ? null
          : Array.from({ length: count }, (_, i) => (
              <View key={i} style={[styles.page, { width }]}>
                {/* Neighbors are ready for the swipe, the rest is loaded when it comes closer. */}
                {Math.abs(i - index) <= 1 ? renderPage(i, width) : null}
              </View>
            ))}
      </ScrollView>
      {wide && index > 0 ? (
        <View style={[styles.turn, styles.previous]}>
          <IconButton icon="back" label={t('common.previous')} onPress={() => turn(-1)} />
        </View>
      ) : null}
      {wide && index < count - 1 ? (
        <View style={[styles.turn, styles.next]}>
          <IconButton icon="forward" label={t('common.next')} onPress={() => turn(1)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { height: '100%' },
  turn: { position: 'absolute', top: '50%', marginTop: -20 },
  previous: { left: 16 },
  next: { right: 16 },
});
