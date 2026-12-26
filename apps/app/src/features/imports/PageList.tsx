import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AddPhotos } from '@/features/photos/PhotoRows';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { CropSheet } from './CropSheet';
import { PageRow } from './PageRow';
import { MAX_PAGES, toPages } from './pages';
import type { Page } from './store';

interface PageListProps {
  pages: readonly Page[];
  onChange: (update: (now: Page[]) => Page[]) => void;
}

/** Photos that are read together, each of which can be turned and cropped. */
export function PageList({ pages, onChange }: PageListProps) {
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
      {pages.map((page, index) => (
        <View key={page.mediaId} style={[styles.page, { borderColor: colors.line }]}>
          <PageRow
            page={page}
            number={index + 1}
            name={t('import.photo', { number: index + 1 })}
            onChange={(changes) => change(page.mediaId, changes)}
            onCrop={() => setCropping(page.mediaId)}
            onRemove={() =>
              onChange((now) => now.filter((other) => other.mediaId !== page.mediaId))
            }
          />
        </View>
      ))}
      {pages.length < MAX_PAGES ? (
        <AddPhotos
          recipeId={null}
          onAdded={(ids) => onChange((now) => [...now, ...toPages(ids)].slice(0, MAX_PAGES))}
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
  page: { borderWidth: 1, borderRadius: radius.sheet, padding: space.sm },
});
