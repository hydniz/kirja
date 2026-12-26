import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AddPhotos } from '@/features/photos/PhotoRows';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { PageRow } from './PageRow';
import { PageViewer, type OpenPage } from './PageViewer';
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
  const [open, setOpen] = useState<OpenPage | null>(null);
  const change = (mediaId: string, changes: Partial<Page>) =>
    onChange((now) =>
      now.map((page) => (page.mediaId === mediaId ? { ...page, ...changes } : page)),
    );
  const nameOf = (index: number) => t('import.photo', { number: index + 1 });
  return (
    <>
      {pages.map((page, index) => (
        <View key={page.mediaId} style={[styles.page, { borderColor: colors.line }]}>
          <PageRow
            page={page}
            name={nameOf(index)}
            onChange={(changes) => change(page.mediaId, changes)}
            onOpen={() => setOpen({ mediaId: page.mediaId, mode: 'view' })}
            onCrop={() => setOpen({ mediaId: page.mediaId, mode: 'crop' })}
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
      <PageViewer
        pages={pages.map((page, index) => ({ page, name: nameOf(index) }))}
        open={open}
        onOpen={setOpen}
        onChange={change}
      />
    </>
  );
}

const styles = StyleSheet.create({
  page: { borderWidth: 1, borderRadius: radius.sheet, padding: space.sm },
});
