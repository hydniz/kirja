import { useEffect, type RefObject } from 'react';
import { Platform } from 'react-native';

/**
 * In the browser a swipe ends with a click on what is underneath. Drops that click while `swiped`
 * says that the row was just moved.
 */
export function useSwallowClick(row: RefObject<unknown>, swiped: { value: boolean }): void {
  useEffect(() => {
    const node = row.current as HTMLElement | null;
    if (Platform.OS !== 'web' || !node) return;
    const swallow = (event: MouseEvent) => {
      if (!swiped.value) return;
      swiped.value = false;
      event.stopPropagation();
      event.preventDefault();
    };
    node.addEventListener('click', swallow, true);
    return () => node.removeEventListener('click', swallow, true);
  }, [row, swiped]);
}
