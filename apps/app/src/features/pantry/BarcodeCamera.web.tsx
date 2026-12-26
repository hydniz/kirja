import { findBarcode, readBarcodeNumber } from '@kirja/core';
import { createElement, useEffect, useEffectEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { grayOf } from '@/lib/gray-picture';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui';

/** Some browsers read barcodes themselves. TypeScript does not know about it yet. */
interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorClass = new (options: { formats: string[] }) => Detector;

/** Browsers give the camera only to pages with HTTPS and on the computer itself. */
export const canFilm = () =>
  typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

const PAUSE_MS = 150;

function detectorOf(): Detector | null {
  const Known = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  try {
    return Known ? new Known({ formats: ['ean_13', 'ean_8', 'upc_a'] }) : null;
  } catch {
    return null;
  }
}

interface BarcodeCameraProps {
  onCode: (code: string) => void;
  /** The camera is missing or may not be used. */
  onFail: () => void;
}

/** Shows the camera until a barcode is in view. */
export function BarcodeCamera({ onCode, onFail }: BarcodeCameraProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const video = useRef<HTMLVideoElement | null>(null);
  const found = useEffectEvent(onCode);
  const fail = useEffectEvent(onFail);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let detector = detectorOf();
    const canvas = document.createElement('canvas');

    async function read(element: HTMLVideoElement): Promise<string | null> {
      if (detector) {
        try {
          const codes = await detector.detect(element);
          return codes.map(({ rawValue }) => readBarcodeNumber(rawValue)).find(Boolean) ?? null;
        } catch {
          // Known to the browser, but not on this device.
          detector = null;
        }
      }
      const picture = grayOf(canvas, element, element.videoWidth, element.videoHeight, 1280);
      return picture && findBarcode(picture.gray, picture.width, picture.height);
    }
    async function look() {
      const element = video.current;
      if (stopped || !element) return;
      const code = element.videoWidth > 0 ? await read(element) : null;
      if (stopped) return;
      if (code) found(code);
      else timer = setTimeout(() => void look(), PAUSE_MS);
    }
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      .then(async (given) => {
        if (stopped) return given.getTracks().forEach((track) => track.stop());
        stream = given;
        if (!video.current) return;
        video.current.srcObject = given;
        await video.current.play();
        await look();
      })
      .catch(() => {
        if (!stopped) fail();
      });
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <View style={styles.box}>
      <View style={styles.frame}>
        {createElement('video', {
          ref: video,
          muted: true,
          playsInline: true,
          'aria-label': t('photos.camera'),
          style: { width: '100%', height: '100%', objectFit: 'cover' },
        })}
        <View style={[styles.guide, { borderColor: colors.surface }]} />
      </View>
      <Text color="inkMuted">{t('barcode.aim')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  frame: {
    aspectRatio: 4 / 3,
    borderRadius: radius.control,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  guide: {
    position: 'absolute',
    left: '12%',
    right: '12%',
    top: '30%',
    bottom: '30%',
    borderWidth: 2,
    borderRadius: radius.control,
    pointerEvents: 'none',
  },
});
