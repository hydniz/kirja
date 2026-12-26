import { useEffect, useEffectEvent, useId, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Path, Svg } from 'react-native-svg';
import { useOpenDialog } from '@/lib/open-dialogs';
import { isWeb } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, measure, Text, type Rect, type Spots } from '@/ui';
import { lit, placeCard, shadePath, type Size } from './place';
import type { PageTip } from './tours';
import { useGlide } from './use-glide';

/** Photos that load late move what is below them, the light goes along. */
const LOOK_EVERY = 250;
const CARD_WIDTH = 340;

const isSame = (a: Rect | null, b: Rect | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height);

interface TourOverlayProps {
  tips: readonly PageTip[];
  spots: Spots;
  /** After the last explanation, or earlier when someone has enough. */
  onDone: () => void;
}

/** Darkens the page except for the part that is explained. */
export function TourOverlay({ tips, spots, onDone }: TourOverlayProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const textId = useId();
  const root = useRef<ComponentRef<typeof View>>(null);
  const nextButton = useRef<ComponentRef<typeof View>>(null);
  const [index, setIndex] = useState(0);
  const [part, setPart] = useState<Rect | null>(null);
  const [screen, setScreen] = useState<Size | null>(null);
  const [cardHeight, setCardHeight] = useState(200);
  useOpenDialog(true);

  const tip = tips[index]!;
  const { spot } = tip;
  const title = t(tip.title);
  const text = t(tip.text);
  const isLast = index === tips.length - 1;

  const next = () => (isLast ? finish() : setIndex(index + 1));
  const back = () => setIndex(Math.max(0, index - 1));
  function finish() {
    // Back to where the page was, the last part can be far down.
    const first = tips.find((candidate) => candidate.spot)?.spot;
    if (first) void spots.reveal(first);
    onDone();
  }

  useEffect(() => {
    let isGone = false;
    async function look() {
      const found = spot ? await spots.find(spot) : null;
      const origin = root.current ? await measure(root.current) : null;
      if (isGone) return;
      const rect = found && {
        ...found.rect,
        x: found.rect.x - (origin?.x ?? 0),
        y: found.rect.y - (origin?.y ?? 0),
      };
      setPart((before) => (isSame(before, rect) ? before : rect));
    }
    void (spot ? spots.reveal(spot) : Promise.resolve()).then(look);
    const timer = setInterval(() => void look(), LOOK_EVERY);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [spots, spot]);

  // The card comes once the size of the screen is known.
  const isReady = screen !== null;
  useEffect(() => {
    if (!isReady) return;
    if (isWeb) nextButton.current?.focus();
    else AccessibilityInfo.announceForAccessibility(`${title}. ${text}`);
  }, [isReady, title, text]);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') next();
    else if (event.key === 'ArrowLeft') back();
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    if (!isWeb) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const light = useGlide(part, still);
  const width = Math.min(CARD_WIDTH, (screen?.width ?? CARD_WIDTH) - 2 * space.md);
  const area = screen && part ? lit(part, screen) : null;
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={still ? 'none' : 'fade'}
      onRequestClose={finish}
      aria-label={title}
    >
      <View
        ref={root}
        collapsable={false}
        style={styles.root}
        onLayout={({ nativeEvent: { layout } }) =>
          setScreen({ width: layout.width, height: layout.height })
        }
      >
        <Pressable aria-hidden tabIndex={-1} onPress={next} style={StyleSheet.absoluteFill}>
          {screen ? (
            <Svg width={screen.width} height={screen.height}>
              <Path
                d={shadePath(light && lit(light, screen), screen)}
                fill={colors.shade}
                fillRule="evenodd"
              />
            </Svg>
          ) : null}
        </Pressable>
        {screen ? (
          <View
            role={isWeb ? undefined : 'dialog'}
            onLayout={({ nativeEvent: { layout } }) => setCardHeight(layout.height)}
            style={[
              styles.card,
              { width, backgroundColor: colors.surface, borderColor: colors.line },
              placeCard(area, { width, height: cardHeight }, screen, insets),
            ]}
          >
            <View nativeID={textId} aria-live="polite" style={styles.text}>
              {tips.length > 1 ? (
                <Text variant="small" color="inkMuted">
                  {t('tour.count', { number: index + 1, count: tips.length })}
                </Text>
              ) : null}
              <Text variant="heading">{title}</Text>
              <Text>{text}</Text>
            </View>
            <View style={styles.buttons}>
              {isLast ? null : <Button kind="quiet" label={t('tour.skip')} onPress={finish} />}
              <View style={styles.grow} />
              {index > 0 ? <Button label={t('common.back')} onPress={back} /> : null}
              <Button
                ref={nextButton}
                kind="primary"
                label={t(isLast ? 'tour.done' : 'tour.next')}
                onPress={next}
                {...(isWeb ? { 'aria-describedby': textId } : null)}
              />
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: {
    position: 'absolute',
    gap: space.lg,
    padding: space.lg,
    borderRadius: radius.sheet,
    borderWidth: 1,
  },
  text: { gap: space.xs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
});
