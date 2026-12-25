import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Pager } from '@/features/photos/Pager';
import { Photo } from '@/features/photos/Photo';
import type { PendingScan } from './scans';

/** The photos something was read from, to compare it with. */
export function ScanPhotos({ pages, height }: { pages: PendingScan['pages']; height: number }) {
  const { t } = useTranslation();
  return (
    <Pager
      count={pages.length}
      style={{ height }}
      renderPage={(index, width) => {
        const page = pages[index]!;
        return (
          <View style={{ width, height: '100%' }}>
            <Photo
              mediaId={page.mediaId}
              size="1920"
              title=""
              fit="contain"
              label={t('import.photo', { number: index + 1 })}
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ rotate: `${page.turns * 90}deg` }] },
              ]}
            />
          </View>
        );
      }}
    />
  );
}
