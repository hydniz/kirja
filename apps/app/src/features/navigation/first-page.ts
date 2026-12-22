import { useNavigationContainerRef } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';

interface AreaState {
  key: string;
  index: number;
  routes: readonly { name: string }[];
}

/** The part of the navigation state that belongs to one area, such as the settings. */
function areaOf(state: unknown, name: string): AreaState | undefined {
  const routes = (state as { routes?: { name: string; state?: unknown }[] } | undefined)?.routes;
  for (const route of routes ?? []) {
    if (route.name === name) return route.state as AreaState | undefined;
    const found = areaOf(route.state, name);
    if (found) return found;
  }
  return undefined;
}

/**
 * Returns to the first page of an area. A page that was opened from another area has no first page
 * below it, so it is put in its place.
 */
export function useFirstPage() {
  const navigation = useNavigationContainerRef();
  const lacksFirstPage = (area: AreaState) => area.routes[0]?.name !== 'index';
  return {
    show(name: string) {
      const area = areaOf(navigation.getRootState(), name);
      if (!area) return;
      const target = area.key;
      if (area.index > 0) navigation.dispatch({ ...StackActions.popToTop(), target });
      if (lacksFirstPage(area)) navigation.dispatch({ ...StackActions.replace('index'), target });
    },
    /** Whether an area only holds pages that were opened from elsewhere. */
    isMissing(name: string) {
      const area = areaOf(navigation.getRootState(), name);
      return area !== undefined && lacksFirstPage(area);
    },
  };
}
