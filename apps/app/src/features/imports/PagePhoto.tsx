import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import type { Crop } from './crop';
import type { Page } from './store';

/** Where the photo is inside the view. */
export interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PagePhotoProps {
  page: Pick<Page, 'mediaId' | 'turns' | 'crop'>;
  label?: string;
  /** Free space around the photo. */
  inset?: number;
  /** Drawn on top, once it is known where the photo is. */
  children?: (frame: Frame) => ReactNode;
}

/** A whole page as large as the space allows, turned the right way. */
export function PagePhoto({ page, label, inset = 0, children }: PagePhotoProps) {
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const isSideways = page.turns % 2 === 1;
  const frame = room && fitted(room, inset, size ?? { width: 3, height: 4 }, isSideways);
  return (
    <View style={styles.fill} onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout)}>
      {frame ? (
        <View
          style={[
            styles.photo,
            // Turned around its middle, so it is laid out with the sides swapped.
            isSideways
              ? {
                  left: frame.left + (frame.width - frame.height) / 2,
                  top: frame.top + (frame.height - frame.width) / 2,
                  width: frame.height,
                  height: frame.width,
                }
              : frame,
            { transform: [{ rotate: `${page.turns * 90}deg` }] },
          ]}
        >
          <Photo
            mediaId={page.mediaId}
            size="1920"
            title=""
            label={label}
            fit="contain"
            style={StyleSheet.absoluteFill}
            onSize={(width, height) => setSize({ width, height })}
          />
        </View>
      ) : null}
      {frame && size ? children?.(frame) : null}
    </View>
  );
}

function fitted(
  room: { width: number; height: number },
  inset: number,
  size: { width: number; height: number },
  isSideways: boolean,
): Frame {
  const [width, height] = isSideways ? [size.height, size.width] : [size.width, size.height];
  const scale = Math.max(
    0,
    Math.min((room.width - 2 * inset) / width, (room.height - 2 * inset) / height),
  );
  return {
    left: (room.width - width * scale) / 2,
    top: (room.height - height * scale) / 2,
    width: width * scale,
    height: height * scale,
  };
}

/** Darkens what is not read. */
export function Shade({ frame, crop }: { frame: Frame; crop: Crop }) {
  const top = crop.y * frame.height;
  const height = crop.height * frame.height;
  const left = crop.x * frame.width;
  const right = left + crop.width * frame.width;
  return (
    <View pointerEvents="none" style={[styles.photo, frame]}>
      <View style={[styles.shade, { top: 0, left: 0, right: 0, height: top }]} />
      <View style={[styles.shade, { top, left: 0, width: left, height }]} />
      <View style={[styles.shade, { top, left: right, right: 0, height }]} />
      <View style={[styles.shade, { top: top + height, left: 0, right: 0, bottom: 0 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  photo: { position: 'absolute' },
  shade: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.62)' },
});
