import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { space } from '@/theme/tokens';
import { IconButton } from '@/ui';
import { turned } from './crop';
import { Cropper } from './Cropper';
import { PagePhoto, Shade } from './PagePhoto';
import type { Page } from './store';

/** Which page is open, and whether the person only looks at it. */
export interface OpenPage {
  mediaId: string;
  mode: 'view' | 'crop';
  /** Where cropping leads back to. */
  from?: 'view';
}

interface PageViewerProps {
  pages: readonly { page: Page; name: string }[];
  open: OpenPage | null;
  onOpen: (open: OpenPage | null) => void;
  /** Without it the pages can only be looked at. */
  onChange?: (mediaId: string, changes: Partial<Page>) => void;
}

/** Pages on the whole screen, where they can also be turned and cropped. */
export function PageViewer({ pages, open, onOpen, onChange }: PageViewerProps) {
  const { t } = useTranslation();
  const index = pages.findIndex(({ page }) => page.mediaId === open?.mediaId);
  const shown = pages[index];
  const back = () => onOpen(open?.from === 'view' ? { mediaId: open.mediaId, mode: 'view' } : null);
  return (
    <PhotoViewer
      title={shown?.name ?? ''}
      photos={pages.map(({ page, name }) => ({ mediaId: page.mediaId, caption: name }))}
      start={shown ? index : null}
      onClose={open?.mode === 'crop' ? back : () => onOpen(null)}
      renderPhoto={(at) => {
        const { page, name } = pages[at]!;
        const { crop } = page;
        return (
          <PagePhoto page={page} label={name}>
            {crop ? (frame) => <Shade frame={frame} crop={crop} /> : undefined}
          </PagePhoto>
        );
      }}
      actions={
        onChange &&
        ((at) => {
          const { page } = pages[at]!;
          return (
            <View style={styles.actions}>
              <IconButton
                icon="rotate"
                label={t('import.turnPhoto')}
                onPress={() => onChange(page.mediaId, turned(page))}
              />
              <IconButton
                icon="crop"
                label={t('import.crop')}
                onPress={() => onOpen({ mediaId: page.mediaId, mode: 'crop', from: 'view' })}
              />
            </View>
          );
        })
      }
      instead={
        shown && open?.mode === 'crop' ? (
          <Cropper
            page={shown.page}
            onCancel={back}
            onDone={(changes) => {
              onChange?.(shown.page.mediaId, changes);
              back();
            }}
          />
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', gap: space.sm } });
