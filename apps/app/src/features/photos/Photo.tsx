import type { MediaVariant } from '@kirja/contracts';
import { Image, type ImageSource } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, Text as NativeText, View, type StyleProp, type ViewStyle } from 'react-native';
import { mediaFiles } from '@/data/media-files';
import { useApp } from '@/features/session/AppProvider';
import { useTheme } from '@/theme/theme';
import { fonts, placeholderTints } from '@/theme/tokens';
import { usePhoto } from './PhotoProvider';

export interface PhotoProps {
  mediaId: string | null;
  /** Long side in pixels that is loaded. */
  size: MediaVariant;
  /** Name of the dish. Its first letter stands in for a missing photo. */
  title: string;
  /** Read by screen readers. Without it the photo counts as decoration. */
  label?: string;
  fit?: 'cover' | 'contain';
  letterSize?: number;
  style?: StyleProp<ViewStyle>;
  /** Pixel size of the loaded image. */
  onSize?: (width: number, height: number) => void;
}

/** A photo from this device or from the server, or a letter on tinted paper. */
export function Photo({
  mediaId,
  size,
  title,
  label,
  fit = 'cover',
  letterSize,
  style,
  onSize,
}: PhotoProps) {
  const { api } = useApp();
  const photo = usePhoto(mediaId);
  const [source, setSource] = useState<{ id: string; value: ImageSource } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const { id, localUri, isUploaded } = photo ?? {};

  useEffect(() => {
    if (!id) return;
    let current = true;
    void (async () => {
      const local = localUri ? await mediaFiles.show(localUri) : null;
      const value = local ? { uri: local } : isUploaded ? await api.photoSource(id, size) : null;
      if (current) setSource(value && { id, value });
    })();
    return () => {
      current = false;
    };
  }, [api, id, localUri, isUploaded, size, attempt]);

  /** The session of the app renews itself, the image view only learns that it was refused. */
  async function retry() {
    if (attempt > 0) return setFailed(true);
    await api.renewSession().catch(() => undefined);
    setAttempt(1);
  }

  const ready = source && source.id === id && !failed;
  return (
    <View
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={[styles.frame, style]}
    >
      <Placeholder title={title} letterSize={letterSize} />
      {ready ? (
        <Image
          key={attempt}
          source={source.value}
          placeholder={photo?.blurhash ? { blurhash: photo.blurhash } : undefined}
          recyclingKey={`${source.id}-${attempt}`}
          contentFit={fit}
          transition={120}
          onError={() => void retry()}
          onLoad={(event) => onSize?.(event.source.width, event.source.height)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

function Placeholder({ title, letterSize = 28 }: { title: string; letterSize?: number }) {
  const { scheme } = useTheme();
  const letter = /\p{L}|\p{N}/u.exec(title)?.[0].toUpperCase() ?? '';
  const [background, ink] =
    placeholderTints[(letter.codePointAt(0) ?? 0) % placeholderTints.length]!;
  const dark = scheme === 'dark';
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.placeholder,
        // In the dark the same pair is used the other way round.
        { backgroundColor: dark ? ink : background },
      ]}
    >
      <NativeText
        allowFontScaling={false}
        style={{
          fontFamily: fonts.serif,
          fontSize: letterSize,
          lineHeight: letterSize * 1.2,
          color: dark ? background : ink,
        }}
      >
        {letter}
      </NativeText>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
});
