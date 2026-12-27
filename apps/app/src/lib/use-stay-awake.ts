import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect } from 'expo-router';
import { useCallback, useId } from 'react';
import { AppState } from 'react-native';

/** Nobody reads a recipe for longer without touching it. */
const AT_MOST = 60 * 60 * 1000;

/**
 * Keeps the screen on while the page is in front. A page that was forgotten lets go after an
 * hour, unless `forever` is set, so that the battery is not empty the next morning.
 */
export function useStayAwake(forever = false): void {
  const tag = useId();
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      // Browsers and power saving may refuse it, the page works without.
      const letGo = () => void deactivateKeepAwake(tag).catch(() => undefined);
      const hold = () => {
        void activateKeepAwakeAsync(tag).catch(() => undefined);
        clearTimeout(timer);
        if (!forever) timer = setTimeout(letGo, AT_MOST);
      };
      hold();
      // Browsers end it whenever the tab is hidden.
      const state = AppState.addEventListener('change', (next) => {
        if (next === 'active') hold();
      });
      return () => {
        clearTimeout(timer);
        state.remove();
        letGo();
      };
    }, [tag, forever]),
  );
}
