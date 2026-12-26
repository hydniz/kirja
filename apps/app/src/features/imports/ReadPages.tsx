import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { Pager } from '@/features/photos/Pager';
import { PagePhoto } from './PagePhoto';
import { PageViewer, type OpenPage } from './PageViewer';
import type { Page } from './store';

interface ReadPagesProps {
  pages: readonly Page[];
  style: StyleProp<ViewStyle>;
}

/** The photos something was read from, to compare it with. A tap shows them large. */
export function ReadPages({ pages, style }: ReadPagesProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<OpenPage | null>(null);
  const named = pages.map((page, index) => ({
    page,
    name: t('import.photo', { number: index + 1 }),
  }));
  return (
    <>
      <Pager
        count={pages.length}
        style={style}
        renderPage={(index, width) => {
          const { page, name } = named[index]!;
          return (
            <Pressable
              role="button"
              aria-label={t('import.enlarge', { name })}
              onPress={() => setOpen({ mediaId: page.mediaId, mode: 'view' })}
              style={{ width, height: '100%' }}
            >
              <PagePhoto page={page} />
            </Pressable>
          );
        }}
      />
      <PageViewer pages={named} open={open} onOpen={setOpen} />
    </>
  );
}
