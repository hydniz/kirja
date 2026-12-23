import { View } from 'react-native';
import { isWeb } from '@/lib/platform';

/**
 * Makes a small control as large as a finger in the browser, where `hitSlop` does nothing. Goes
 * inside the control, with the same distance.
 */
export function Reach({ x = 0, y = 0 }: { x?: number; y?: number }) {
  if (!isWeb) return null;
  return <View style={{ position: 'absolute', top: -y, bottom: -y, left: -x, right: -x }} />;
}
