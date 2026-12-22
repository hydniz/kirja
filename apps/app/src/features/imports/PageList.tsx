import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AddPhotos } from '@/features/photos/PhotoRows';
import { Photo } from '@/features/photos/Photo';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { IconButton, Text } from '@/ui';
import { CropSheet } from './CropSheet';
import type { Page } from './store';

const MAX_PAGES = 8;

interface PageListProps {
  pages: readonly Page[];
  onChange: (update: (now: Page[]) => Page[]) => void;
  /** Photos of a place instead of pages of a book. */
  isPhoto?: boolean;
}

/** Photos to be read, each of which can be turned and cropped. */
export function PageList({ pages, onChange, isPhoto }: PageListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [cropping, setCropping] = useState<string | null>(null);
  const change = (mediaId: string, changes: Partial<Page>) =>
    onChange((now) =>
      now.map((page) => (page.mediaId === mediaId ? { ...page, ...changes } : page)),
    );
  const open = pages.find((page) => page.mediaId === cropping) ?? null;
  return (
    <>
      {pages.map((page, index) => {
        const number = index + 1;
        const name = t(isPhoto ? 'import.photo' : 'import.page', { number });
        return (
          <View key={page.mediaId} style={[styles.page, { borderColor: colors.line }]}>
            <View style={styles.thumb}>
              <Photo
                mediaId={page.mediaId}
                size="320"
                title=""
                style={[
                  StyleSheet.absoluteFill,
                  { transform: [{ rotate: `${page.turns * 90}deg` }] },
                ]}
              />
            </View>
            <View style={styles.grow}>
              <Text variant="bodyBold">{name}</Text>
              {page.crop ? (
                <Text variant="small" color="inkMuted">
                  {t('import.cropped')}
                </Text>
              ) : null}
            </View>
            <IconButton
              kind="quiet"
              icon="rotate"
              label={t('import.turn', { number })}
              onPress={() => change(page.mediaId, { turns: (page.turns + 1) % 4, crop: null })}
            />
            <IconButton
              kind="quiet"
              icon="crop"
              label={t('import.cropPage', { number })}
              onPress={() => setCropping(page.mediaId)}
            />
            <IconButton
              kind="quiet"
              icon="trash"
              label={`${t('common.remove')} ${name}`}
              onPress={() =>
                onChange((now) => now.filter((other) => other.mediaId !== page.mediaId))
              }
            />
          </View>
        );
      })}
      {pages.length < MAX_PAGES ? (
        <AddPhotos
          recipeId={null}
          onAdded={(ids) =>
            onChange((now) =>
              [...now, ...ids.map((mediaId) => ({ mediaId, turns: 0, crop: null }))].slice(
                0,
                MAX_PAGES,
              ),
            )
          }
        />
      ) : null}
      <CropSheet
        key={cropping ?? ''}
        page={open}
        onClose={() => setCropping(null)}
        onChange={(crop) => open && change(open.mediaId, { crop })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  page: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.sheet,
    padding: space.sm,
  },
  thumb: { width: 64, height: 64, overflow: 'hidden', borderRadius: radius.control },
});
