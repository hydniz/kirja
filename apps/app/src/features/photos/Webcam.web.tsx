import { createElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@/theme/tokens';
import { Button, Sheet, Text } from '@/ui';

/**
 * On computers the file dialog is all a browser offers for "camera", so Kirja shows the webcam
 * itself. Phones and tablets get the camera of the system through the file input.
 */
export function useWebcam() {
  const [usable] = useState(
    () =>
      typeof navigator !== 'undefined' &&
      !!navigator.mediaDevices?.getUserMedia &&
      !window.matchMedia('(pointer: coarse)').matches,
  );
  return usable;
}

interface WebcamProps {
  open: boolean;
  onClose: () => void;
  onPhoto: (uri: string) => void;
}

export function Webcam({ open, onClose, onPhoto }: WebcamProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('photos.camera')}>
      {open ? <Live onClose={onClose} onPhoto={onPhoto} /> : null}
    </Sheet>
  );
}

function Live({ onClose, onPhoto }: Omit<WebcamProps, 'open'>) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((found) => {
        if (stopped) return found.getTracks().forEach((track) => track.stop());
        stream = found;
        if (video.current) {
          video.current.srcObject = found;
          void video.current.play().then(() => setReady(true));
        }
      })
      .catch(() => setFailed(true));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function take() {
    const element = video.current;
    if (!element || element.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext('2d')?.drawImage(element, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onPhoto(URL.createObjectURL(blob));
        onClose();
      },
      'image/jpeg',
      0.92,
    );
  }

  if (failed) {
    return (
      <Text color="danger" role="alert">
        {t('photos.noCamera')}
      </Text>
    );
  }
  return (
    <View style={styles.box}>
      <View style={styles.frame}>
        {createElement('video', {
          ref: video,
          muted: true,
          playsInline: true,
          'aria-label': t('photos.camera'),
          style: { width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' },
        })}
      </View>
      <Button
        size="large"
        kind="primary"
        icon="camera"
        label={t('photos.take')}
        disabled={!ready}
        onPress={take}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.lg },
  frame: {
    aspectRatio: 4 / 3,
    borderRadius: radius.control,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
});
