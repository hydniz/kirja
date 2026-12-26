import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { radius, space } from '@/theme/tokens';
import { IconButton, Text } from '@/ui';
import type { Page } from './store';

interface PageRowProps {
  page: Page;
  number: number;
  name: string;
  onChange: (changes: Partial<Page>) => void;
  onCrop: () => void;
  onRemove: () => void;
}

/** A photo to be read, with buttons to turn, crop and remove it. */
export function PageRow({ page, number, name, onChange, onCrop, onRemove }: PageRowProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <PageThumb page={page} size={64} />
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
        onPress={() => onChange({ turns: (page.turns + 1) % 4, crop: null })}
      />
      <IconButton
        kind="quiet"
        icon="crop"
        label={t('import.cropPage', { number })}
        onPress={onCrop}
      />
      <IconButton
        kind="quiet"
        icon="trash"
        label={`${t('common.remove')} ${name}`}
        onPress={onRemove}
      />
    </View>
  );
}

export function PageThumb({ page, size }: { page: Page; size: number }) {
  return (
    <View style={[styles.thumb, { width: size, height: size }]}>
      <Photo
        mediaId={page.mediaId}
        size="320"
        title=""
        style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${page.turns * 90}deg` }] }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  grow: { flex: 1 },
  thumb: { overflow: 'hidden', borderRadius: radius.control },
});
