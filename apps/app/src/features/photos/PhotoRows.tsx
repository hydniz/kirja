import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { isWeb } from '@/lib/platform';
import { choosePhotos, MAX_PHOTOS, takePhoto } from '@/lib/photos';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, IconButton, moveItem, SortableList, Text } from '@/ui';
import { Photo } from './Photo';
import { usePhoto } from './PhotoProvider';
import { useWebcam, Webcam } from './Webcam';

export interface PhotoItem {
  /** Stable key of the row. */
  id: string;
  mediaId: string;
}

interface PhotoRowsProps<T extends PhotoItem> {
  photos: readonly T[];
  coverId: string | null;
  onOrder: (photos: T[]) => void;
  onCover: (photo: T) => void;
  onRemove: (photo: T) => void;
  /** Shown between the picture and the buttons. */
  details?: (photo: T) => ReactNode;
}

/** Photos of a recipe in their order, with the one shown in lists marked. */
export function PhotoRows<T extends PhotoItem>(props: PhotoRowsProps<T>) {
  const { photos, coverId, onOrder, onCover, onRemove, details } = props;
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <SortableList
      items={photos}
      keyOf={(photo) => photo.id}
      onMove={(from, to) => onOrder(moveItem(photos, from, to))}
      renderItem={(photo, handle, index) => {
        const isCover = photo.mediaId === coverId;
        return (
          <View style={[styles.row, { borderBottomColor: colors.rowLine }]}>
            <Photo
              mediaId={photo.mediaId}
              size="320"
              title=""
              label={t('recipe.photo', { number: index + 1, count: photos.length })}
              style={styles.photo}
            />
            <View style={styles.details}>
              {details?.(photo)}
              <Status mediaId={photo.mediaId} />
            </View>
            <IconButton
              icon={isCover ? 'star' : 'starOutline'}
              kind={isCover ? 'selected' : 'quiet'}
              label={t(isCover ? 'photos.cover' : 'photos.makeCover')}
              aria-pressed={isCover}
              onPress={() => onCover(photo)}
            />
            <IconButton
              icon="trash"
              kind="quiet"
              label={t('common.remove')}
              onPress={() => onRemove(photo)}
            />
            {handle}
          </View>
        );
      }}
    />
  );
}

const reasons = ['payload_too_large', 'unsupported_image', 'file_missing'] as const;

function Status({ mediaId }: { mediaId: string }) {
  const { t } = useTranslation();
  const { media } = useApp();
  const photo = usePhoto(mediaId);
  if (!photo?.failure) return null;
  const reason = reasons.find((known) => known === photo.failure);
  return (
    <>
      <Text variant="meta" color="danger">
        {t(reason ? `photos.reasons.${reason}` : 'photos.failed')}
      </Text>
      {reason === 'file_missing' || reason === 'unsupported_image' ? null : (
        <View style={styles.retry}>
          <Button label={t('common.retry')} onPress={() => void media.retry([mediaId])} />
        </View>
      )}
    </>
  );
}

/** Adds photos from the device, the camera, or dropped on the page. */
export function AddPhotos({
  recipeId,
  onAdded,
}: {
  recipeId: string | null;
  onAdded: (mediaIds: string[]) => void;
}) {
  const { t } = useTranslation();
  const { media } = useApp();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const [notAdded, setNotAdded] = useState(false);
  const webcam = useWebcam();
  const [filming, setFilming] = useState(false);

  async function add(uris: readonly string[]) {
    if (uris.length === 0) return;
    setBusy(true);
    setNotAdded(false);
    const ids: string[] = [];
    try {
      for (const uri of uris) ids.push(await media.add(uri, recipeId));
    } catch (error) {
      console.error('Could not keep a photo', error);
      setNotAdded(true);
    }
    if (ids.length > 0) onAdded(ids);
    setBusy(false);
  }
  useDroppedPhotos((uris) => void add(uris));
  return (
    <View style={styles.add}>
      <Button
        icon="image"
        label={t('photos.choose')}
        disabled={busy}
        onPress={() => void choosePhotos().then(add)}
      />
      <Button
        icon="camera"
        label={t('photos.camera')}
        disabled={busy}
        onPress={() =>
          webcam
            ? setFilming(true)
            : void takePhoto().then((uris) => {
                setDenied(uris === null);
                return add(uris ?? []);
              })
        }
      />
      <Webcam open={filming} onClose={() => setFilming(false)} onPhoto={(uri) => void add([uri])} />
      {denied ? (
        <Text variant="meta" color="danger" role="alert">
          {t('photos.noCamera')}
        </Text>
      ) : null}
      {notAdded ? (
        <Text variant="meta" color="danger" role="alert">
          {t('photos.notAdded')}
        </Text>
      ) : null}
    </View>
  );
}

/** Browsers: pictures can be dropped anywhere on the page or pasted. */
function useDroppedPhotos(onDrop: (uris: string[]) => void) {
  const drop = useEffectEvent(onDrop);
  useEffect(() => {
    if (!isWeb) return;
    const allow = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    };
    const take = (event: DragEvent | ClipboardEvent, data: DataTransfer | null) => {
      const files = [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));
      if (files.length === 0) return;
      event.preventDefault();
      drop(files.slice(0, MAX_PHOTOS).map((file) => URL.createObjectURL(file)));
    };
    const onDropped = (event: DragEvent) => take(event, event.dataTransfer);
    const onPaste = (event: ClipboardEvent) => {
      const data = event.clipboardData;
      const isTyping = (event.target as Element | null)?.closest?.('input, textarea');
      // Office programs copy a picture of the text along with it.
      if (isTyping && data?.types.includes('text/plain')) return;
      take(event, data);
    };
    window.addEventListener('dragover', allow);
    window.addEventListener('drop', onDropped);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragover', allow);
      window.removeEventListener('drop', onDropped);
      window.removeEventListener('paste', onPaste);
    };
  }, []);
}

const styles = StyleSheet.create({
  retry: { flexDirection: 'row' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
  },
  photo: { width: 72, height: 72, borderRadius: radius.control },
  details: { flex: 1, gap: space.xs, paddingHorizontal: space.sm },
  add: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
