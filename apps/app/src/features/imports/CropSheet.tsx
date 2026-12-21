import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanResponder, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Sheet } from '@/ui';
import type { Page } from './store';

type Crop = NonNullable<Page['crop']>;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Drag across the page to keep only the recipe, for pages with two recipes or a lot of margin. */
export function CropSheet({
  page,
  onClose,
  onChange,
}: {
  page: Page | null;
  onClose: () => void;
  onChange: (crop: Crop | null) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [room, setRoom] = useState(0);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [crop, setCrop] = useState<Crop | null>(page?.crop ?? null);
  const [drag] = useState(() => createDrag());

  const sideways = (page?.turns ?? 0) % 2 === 1;
  const ratio = size ? (sideways ? size.height / size.width : size.width / size.height) : 0.75;
  const width = Math.min(room, 520);
  const height = Math.min(width / ratio, 520);
  const shown = { width: height * ratio, height };

  useEffect(() => {
    drag.update({ width: shown.width, height: shown.height }, setCrop);
  }, [drag, shown.width, shown.height]);

  if (!page) return null;
  const inner = sideways
    ? {
        width: shown.height,
        height: shown.width,
        left: (shown.width - shown.height) / 2,
        top: (shown.height - shown.width) / 2,
      }
    : { width: shown.width, height: shown.height, left: 0, top: 0 };
  return (
    <Sheet open onClose={onClose} title={t('import.crop')}>
      <View style={styles.room} onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
        {room > 0 ? (
          <View style={[shown, styles.frame]}>
            <View
              style={[
                styles.image,
                inner,
                { transform: [{ rotate: `${(page.turns ?? 0) * 90}deg` }] },
              ]}
            >
              <Photo
                mediaId={page.mediaId}
                size="960"
                title=""
                fit="contain"
                style={StyleSheet.absoluteFill}
                onSize={(w, h) => setSize({ width: w, height: h })}
              />
            </View>
            {crop ? (
              <View
                pointerEvents="none"
                style={[
                  styles.selection,
                  {
                    left: crop.x * shown.width,
                    top: crop.y * shown.height,
                    width: crop.width * shown.width,
                    height: crop.height * shown.height,
                    borderColor: colors.accent,
                  },
                ]}
              />
            ) : null}
            <View
              {...drag.handlers}
              style={StyleSheet.absoluteFill}
              role="img"
              aria-label={t('import.crop')}
            />
          </View>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button
          label={t('import.wholePage')}
          onPress={() => {
            setCrop(null);
            onChange(null);
          }}
        />
        <Button
          kind="primary"
          label={t('common.done')}
          onPress={() => {
            onChange(crop);
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

/** The gesture keeps its own state, the component hands it the current size. */
function createDrag() {
  let box = { width: 1, height: 1 };
  let set: (crop: Crop | null) => void = () => undefined;
  let start = { x: 0, y: 0 };
  const at = (event: GestureResponderEvent) => ({
    x: clamp(event.nativeEvent.locationX / box.width),
    y: clamp(event.nativeEvent.locationY / box.height),
  });
  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      start = at(event);
    },
    onPanResponderMove: (_, gesture) => {
      const end = {
        x: clamp(start.x + gesture.dx / box.width),
        y: clamp(start.y + gesture.dy / box.height),
      };
      const width = Math.abs(end.x - start.x);
      const height = Math.abs(end.y - start.y);
      if (width < 0.05 || height < 0.05) return;
      set({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width, height });
    },
  });
  return {
    handlers: responder.panHandlers,
    update(size: { width: number; height: number }, onCrop: (crop: Crop | null) => void) {
      box = { width: Math.max(1, size.width), height: Math.max(1, size.height) };
      set = onCrop;
    },
  };
}

const styles = StyleSheet.create({
  room: { alignItems: 'center', width: '100%' },
  frame: { overflow: 'hidden' },
  image: { position: 'absolute' },
  selection: {
    position: 'absolute',
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.md },
});
