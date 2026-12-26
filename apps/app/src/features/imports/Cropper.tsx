import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@kirja/contracts';
import { PanResponder, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePhoto } from '@/features/photos/PhotoProvider';
import { useApp } from '@/features/session/AppProvider';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, IconButton, Text } from '@/ui';
import { cropOrNull, dragged, gripAt, turned, WHOLE, type Crop, type Grip } from './crop';
import { PagePhoto, Shade, type Frame } from './PagePhoto';
import type { Page } from './store';

/** Space around the photo, so that a corner at its edge can be reached with a thumb. */
const AROUND = 28;
const STEP = 0.02;

interface CropperProps {
  page: Page;
  onCancel: () => void;
  onDone: (changes: Pick<Page, 'turns' | 'crop'>) => void;
}

/** Leaves only the recipe of a page, for pages with two recipes or a lot around it. */
export function Cropper({ page, onCancel, onDone }: CropperProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(page);
  const [isSuggested, setSuggested] = useState(false);
  const isTouched = useRef(page.crop !== null);
  const crop = draft.crop ?? WHOLE;
  const change = (next: Crop | null) => {
    isTouched.current = true;
    setSuggested(false);
    setDraft((now) => ({ ...now, crop: next }));
  };

  const suggest = useEffectEvent((found: Crop) => {
    if (isTouched.current) return;
    setSuggested(true);
    // Found on the photo as it was taken, the person may have turned it since.
    setDraft((now) => {
      let next = { turns: 0, crop: found };
      while (next.turns !== now.turns) next = turned(next);
      return { ...now, ...next };
    });
  });
  const { api: server } = useApp();
  const isUploaded = usePhoto(page.mediaId)?.isUploaded ?? false;
  useEffect(() => {
    if (!isUploaded || isTouched.current) return;
    const controller = new AbortController();
    void server
      .call(api.photoPage, { params: { id: page.mediaId }, signal: controller.signal })
      .then(({ crop: found }) => found && suggest(found))
      // Only a help. Without an answer the frame starts around the whole photo.
      .catch(() => undefined);
    return () => controller.abort();
  }, [server, page.mediaId, isUploaded]);
  return (
    <View
      role="dialog"
      aria-label={t('import.crop')}
      style={[
        styles.root,
        {
          backgroundColor: colors.bg,
          paddingTop: insets.top + space.md,
          paddingBottom: insets.bottom + space.lg,
        },
      ]}
    >
      <View style={styles.bar}>
        <IconButton icon="close" label={t('common.cancel')} onPress={onCancel} />
        <Text variant="bodyBold" style={styles.grow}>
          {t('import.crop')}
        </Text>
        <IconButton
          icon="rotate"
          label={t('import.turnPhoto')}
          onPress={() => setDraft((now) => turned(now))}
        />
      </View>
      <PagePhoto page={draft} inset={AROUND}>
        {(frame) => (
          <>
            <Shade frame={frame} crop={crop} />
            <Outline frame={frame} crop={crop} onChange={change} />
            <Grab frame={frame} crop={crop} onChange={change} />
          </>
        )}
      </PagePhoto>
      <Text variant="small" color="inkMuted" style={styles.hint}>
        {t(isSuggested ? 'import.cropFound' : 'import.cropHint')}
      </Text>
      <View style={styles.actions}>
        <Button
          size="large"
          label={t('import.wholePage')}
          disabled={cropOrNull(crop) === null}
          onPress={() => change(null)}
        />
        <Button
          size="large"
          kind="primary"
          label={t('common.done')}
          onPress={() => onDone({ turns: draft.turns, crop: cropOrNull(crop) })}
        />
      </View>
    </View>
  );
}

interface FrameProps {
  frame: Frame;
  crop: Crop;
  onChange: (crop: Crop) => void;
}

const corners = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
] as const;
const sides = [
  { name: 'left', grip: { x: -1, y: 0 } },
  { name: 'top', grip: { x: 0, y: -1 } },
  { name: 'right', grip: { x: 1, y: 0 } },
  { name: 'bottom', grip: { x: 0, y: 1 } },
] as const;

/** The frame with its corners. Every side can also be moved with the keyboard. */
function Outline({ frame, crop, onChange }: FrameProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const left = frame.left + crop.x * frame.width;
  const top = frame.top + crop.y * frame.height;
  const width = crop.width * frame.width;
  const height = crop.height * frame.height;
  const color = colors.accent;
  return (
    <>
      <View style={[styles.outline, { left, top, width, height, borderColor: color }]} />
      {corners.map(({ x, y }) => (
        <View
          key={`${x} ${y}`}
          style={[
            styles.corner,
            {
              left: x < 0 ? left - THICK : left + width + THICK - CORNER,
              top: y < 0 ? top - THICK : top + height + THICK - CORNER,
              borderColor: color,
              [x < 0 ? 'borderLeftWidth' : 'borderRightWidth']: THICK,
              [y < 0 ? 'borderTopWidth' : 'borderBottomWidth']: THICK,
            },
          ]}
        />
      ))}
      {sides.map(({ name, grip }) => {
        const isUpright = grip.x !== 0;
        const at = isUpright
          ? grip.x < 0
            ? crop.x
            : crop.x + crop.width
          : grip.y < 0
            ? crop.y
            : crop.y + crop.height;
        const move = (by: number) =>
          onChange(dragged(crop, grip, { x: isUpright ? by : 0, y: isUpright ? 0 : by }));
        return (
          <View
            key={name}
            role="slider"
            aria-label={t(`import.side.${name}`)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(at * 100)}
            focusable
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={({ nativeEvent }) =>
              move(nativeEvent.actionName === 'increment' ? STEP : -STEP)
            }
            // @ts-expect-error onKeyDown exists on the web only
            onKeyDown={(event: KeyboardEvent) => {
              if (event.key === 'ArrowRight' || event.key === 'ArrowDown') move(STEP);
              else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') move(-STEP);
              else return;
              event.preventDefault();
            }}
            style={[
              styles.side,
              { backgroundColor: color },
              isUpright
                ? {
                    left: grip.x < 0 ? left - THICK : left + width,
                    top: top + height / 2 - SIDE / 2,
                    width: THICK,
                    height: SIDE,
                  }
                : {
                    left: left + width / 2 - SIDE / 2,
                    top: grip.y < 0 ? top - THICK : top + height,
                    width: SIDE,
                    height: THICK,
                  },
            ]}
          />
        );
      })}
    </>
  );
}

/** Takes the finger anywhere on the page, also next to the photo. */
function Grab(props: FrameProps) {
  const [drag] = useState(() => createDrag(props));
  useEffect(() => drag.update(props));
  return <View {...drag.responder.panHandlers} style={[StyleSheet.absoluteFill, styles.grab]} />;
}

/** The responder is made once and reads the newest props, a drag outlives many renders. */
function createDrag(initial: FrameProps) {
  let current = initial;
  let start: { crop: Crop; grip: Grip } | null = null;
  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: ({ nativeEvent }) => {
      const { frame, crop } = current;
      const at = { x: nativeEvent.locationX - frame.left, y: nativeEvent.locationY - frame.top };
      start = { crop, grip: gripAt(crop, frame, at) };
    },
    onPanResponderMove: (_, { dx, dy }) => {
      if (!start) return;
      const { frame, onChange } = current;
      onChange(dragged(start.crop, start.grip, { x: dx / frame.width, y: dy / frame.height }));
    },
  });
  return {
    responder,
    update: (props: FrameProps) => {
      current = props;
    },
  };
}

const THICK = 5;
const CORNER = 28;
const SIDE = 36;

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg },
  grow: { flex: 1 },
  hint: { textAlign: 'center', paddingHorizontal: space.lg },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  outline: { position: 'absolute', borderWidth: 1 },
  corner: { position: 'absolute', width: CORNER, height: CORNER },
  side: { position: 'absolute', borderRadius: 2 },
  // Without it a browser on a phone would scroll or go back instead.
  grab: { touchAction: 'none', cursor: 'grab', userSelect: 'none' } as object,
});
