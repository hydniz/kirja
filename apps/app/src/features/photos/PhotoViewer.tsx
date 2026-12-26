import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOpenDialog } from '@/lib/open-dialogs';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { IconButton, Text } from '@/ui';
import { Pager } from './Pager';
import { Photo } from './Photo';
import { Zoom } from './Zoom';

export interface ViewerPhoto {
  mediaId: string;
  caption: string | null;
}

interface PhotoViewerProps {
  photos: readonly ViewerPhoto[];
  title: string;
  /** Index of the photo to start with, null while closed. */
  start: number | null;
  onClose: () => void;
  /** Buttons for the photo that is shown. */
  actions?: (index: number) => ReactNode;
  /** Draws a photo that needs more than its picture. */
  renderPhoto?: (index: number) => ReactNode;
  /** Takes the place of the photos, for a tool that needs the whole screen. */
  instead?: ReactNode;
}

/** Photos on the whole screen. */
export function PhotoViewer({ start, onClose, instead, ...props }: PhotoViewerProps) {
  useOpenDialog(start !== null);
  return (
    <Modal visible={start !== null} transparent animationType="fade" onRequestClose={onClose}>
      {start === null ? null : instead ? (
        instead
      ) : (
        <Viewer start={start} onClose={onClose} {...props} />
      )}
    </Modal>
  );
}

function Viewer({
  photos,
  title,
  start,
  onClose,
  actions,
  renderPhoto,
}: Omit<PhotoViewerProps, 'instead'> & { start: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(start);
  const [isZoomed, setZoomed] = useState(false);
  const caption = photos[index]?.caption;
  return (
    <View
      role="dialog"
      aria-label={title}
      style={[
        styles.root,
        {
          backgroundColor: colors.bg,
          paddingTop: insets.top + space.md,
          paddingBottom: insets.bottom + space.md,
        },
      ]}
    >
      <View style={styles.bar}>
        <IconButton icon="close" label={t('common.close')} onPress={onClose} />
        <Text variant="small" color="inkMuted" style={styles.grow}>
          {`${index + 1} / ${photos.length}`}
        </Text>
        {actions?.(index)}
      </View>
      <Pager
        keyboard
        isLocked={isZoomed}
        count={photos.length}
        initial={start}
        onChange={setIndex}
        style={styles.grow}
        renderPage={(i) => (
          <Zoom isActive={i === index} onZoomed={setZoomed}>
            {renderPhoto?.(i) ?? (
              <Photo
                mediaId={photos[i]!.mediaId}
                size="1920"
                title={title}
                label={
                  photos[i]!.caption ?? t('recipe.photo', { number: i + 1, count: photos.length })
                }
                fit="contain"
                style={styles.photo}
              />
            )}
          </Zoom>
        )}
      />
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg },
  grow: { flex: 1 },
  photo: { flex: 1 },
  caption: { paddingHorizontal: space.xl, textAlign: 'center' },
});
