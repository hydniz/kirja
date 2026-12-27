import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { radius, space } from '@/theme/tokens';
import { IconButton, Text } from '@/ui';
import { turned } from './crop';
import type { Page } from './store';

interface PageRowProps {
  page: Page;
  name: string;
  /** Tells pages of several recipes apart, for screen readers. */
  fullName?: string;
  onChange: (changes: Partial<Page>) => void;
  onOpen: () => void;
  onCrop: () => void;
  onRemove: () => void;
}

/** A photo to be read, with buttons to turn, crop and remove it. */
export function PageRow({
  page,
  name,
  fullName = name,
  onChange,
  onOpen,
  onCrop,
  onRemove,
}: PageRowProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <Pressable
        role="button"
        aria-label={t('import.enlarge', { name: fullName })}
        onPress={onOpen}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <PageThumb page={page} size={64} />
      </Pressable>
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
        label={t('import.turn', { name: fullName })}
        onPress={() => onChange(turned(page))}
      />
      <IconButton
        kind="quiet"
        icon="crop"
        label={t('import.cropPage', { name: fullName })}
        onPress={onCrop}
      />
      <IconButton
        kind="quiet"
        icon="trash"
        label={`${t('common.remove')} ${fullName}`}
        caption={t('common.remove')}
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
  pressed: { opacity: 0.6 },
  thumb: { overflow: 'hidden', borderRadius: radius.control },
});
