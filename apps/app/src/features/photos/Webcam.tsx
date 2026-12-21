/** Phones open their own camera, only browsers need a webcam view. */
export const useWebcam = () => false;

export function Webcam(_: { open: boolean; onClose: () => void; onPhoto: (uri: string) => void }) {
  return null;
}
