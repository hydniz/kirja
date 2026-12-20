import { useWindowDimensions } from 'react-native';
import { wideLayout } from '@/theme/tokens';

export function useWideLayout(): boolean {
  return useWindowDimensions().width >= wideLayout;
}
