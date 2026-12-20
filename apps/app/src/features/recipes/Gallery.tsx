import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Pager } from '@/features/photos/Pager';
import { Photo } from '@/features/photos/Photo';
import { PhotoViewer, type ViewerPhoto } from '@/features/photos/PhotoViewer';
import { useWideLayout } from '@/ui';

const MAX_DOTS = 10;

/** The pictures above a recipe. */
export function Gallery({ photos, title }: { photos: readonly ViewerPhoto[]; title: string }) {
  const { t } = useTranslation();
  const wide = useWideLayout();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View style={{ height: wide ? 340 : 260 }}>
      <Pager
        count={photos.length}
        onChange={setIndex}
        style={styles.pager}
        renderPage={(i) => (
          <Pressable
            role="button"
            aria-label={t('recipe.photo', { number: i + 1, count: photos.length })}
            onPress={() => setOpen(i)}
            style={styles.pager}
          >
            <Photo mediaId={photos[i]!.mediaId} size="960" title={title} style={styles.pager} />
          </Pressable>
        )}
      />
      {photos.length > 1 && photos.length <= MAX_DOTS ? (
        <View style={styles.dots} pointerEvents="none">
          {photos.map((photo, i) => (
            <View key={photo.mediaId} style={[styles.dot, i === index && styles.current]} />
          ))}
        </View>
      ) : null}
      <PhotoViewer photos={photos} title={title} start={open} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  pager: { flex: 1 },
  dots: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  // A thin dark rim keeps the dots visible on bright photos.
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,253,249,0.6)',
    boxShadow: '0 0 2px rgba(31,27,22,0.45)',
  },
  current: { width: 18, backgroundColor: '#FFFDF9' },
});
