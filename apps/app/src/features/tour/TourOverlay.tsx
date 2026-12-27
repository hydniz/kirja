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
import { Button, IconButton, measure, Text, type Rect, type Spots } from '@/ui';
import { cleanHeight, type Box } from './cut';
import {
  AROUND,
  lightPath,
  lit,
  mostLit,
  placeCard,
  placePointer,
  shadePath,
  type Size,
} from './place';
import type { PageTip } from './tours';
import { useGlide } from './use-glide';

/** Photos that load late move what is below them, the light goes along. */
const LOOK_EVERY = 250;
const CARD_WIDTH = 320;
const cardWidthOn = (screen: Size | null) =>
  Math.min(CARD_WIDTH, (screen?.width ?? CARD_WIDTH) - 2 * space.lg);
const POINTER = 14;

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
  const cardRef = useRef<ComponentRef<typeof View>>(null);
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
      if (rect && screen) {
        const most = mostLit(rect, screen, cardWidthOn(screen));
        if (rect.height > most) {
          const height = cleanHeight(found.view as unknown as Box, most);
          // The outline runs along the end of the row, without the space it has elsewhere.
          if (height !== null) rect.height = height - AROUND;
        }
      }
      setPart((before) => (isSame(before, rect) ? before : rect));
    }
    void (spot ? spots.reveal(spot) : Promise.resolve()).then(look);
    const timer = setInterval(() => void look(), LOOK_EVERY);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [spots, spot, screen]);

  // The card comes once the size of the screen is known.
  const isReady = screen !== null;
  useEffect(() => {
    if (!isReady) return;
    // The card and not a button, which would look pressed all the time.
    if (isWeb) cardRef.current?.focus();
    else AccessibilityInfo.announceForAccessibility(`${title}. ${text}`);
  }, [isReady, title, text]);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const isOnCard = document.activeElement === (cardRef.current as unknown as Element | null);
    if (event.key === 'ArrowRight' || (event.key === 'Enter' && isOnCard)) next();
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

  const glide = useGlide(part, still);
  const width = cardWidthOn(screen);
  const light = glide && screen && lit(glide, screen, width);
  const card = { width, height: cardHeight };
  const area = part && screen && lit(part, screen, width);
  const place = screen && placeCard(area, card, screen, insets);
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
              <Path d={shadePath(light, screen)} fill={colors.shade} fillRule="evenodd" />
              {light ? (
                <Path d={lightPath(light)} fill="none" stroke={colors.accent} strokeWidth={2} />
              ) : null}
            </Svg>
          ) : null}
        </Pressable>
        {screen && place ? (
          <View
            ref={cardRef}
            role={isWeb ? undefined : 'dialog'}
            {...(isWeb ? { tabIndex: -1, 'aria-describedby': textId } : null)}
            onLayout={({ nativeEvent: { layout } }) => setCardHeight(layout.height)}
            style={[
              styles.card,
              { width, backgroundColor: colors.tip, left: place.left, top: place.top },
            ]}
          >
            {area && place.side ? (
              <View
                aria-hidden
                style={[
                  styles.pointer,
                  { backgroundColor: colors.tip },
                  placePointer(place, area, card, POINTER),
                ]}
              />
            ) : null}
            <View nativeID={textId} aria-live="polite" style={styles.text}>
              <Text variant="heading" style={isLast ? undefined : styles.title}>
                {title}
              </Text>
              <Text>{text}</Text>
            </View>
            <View style={styles.footer}>
              {tips.length > 1 ? (
                <View
                  role="img"
                  aria-label={t('tour.count', { number: index + 1, count: tips.length })}
                  style={styles.dots}
                >
                  {tips.map(({ key }, dot) => (
                    <View
                      key={key}
                      style={[
                        styles.dot,
                        { backgroundColor: dot === index ? colors.accent : colors.lineStrong },
                      ]}
                    />
                  ))}
                </View>
              ) : null}
              <View style={styles.grow} />
              {index > 0 ? (
                <IconButton kind="quiet" icon="back" label={t('common.back')} onPress={back} />
              ) : null}
              <Button kind="primary" label={t(isLast ? 'tour.done' : 'tour.next')} onPress={next} />
            </View>
            {isLast ? null : (
              <View style={styles.close}>
                <IconButton kind="quiet" icon="close" label={t('tour.skip')} onPress={finish} />
              </View>
            )}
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
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.sheet,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  pointer: {
    position: 'absolute',
    width: POINTER,
    height: POINTER,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  text: { gap: space.xs },
  // Room for the button that closes.
  title: { paddingRight: space.xxxl },
  close: { position: 'absolute', top: space.sm, right: space.sm },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  grow: { flex: 1 },
});
