import { useWindowDimensions } from 'react-native';
import { splitLayout, wideLayout } from '@/theme/tokens';

export function useWideLayout(): boolean {
  return useWindowDimensions().width >= wideLayout;
}

/** Whether a list and its detail fit next to each other beside the sidebar. */
export function useSplitLayout(): boolean {
  return useWindowDimensions().width >= splitLayout;
}
