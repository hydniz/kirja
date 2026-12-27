import { router, type Href } from 'expo-router';

/** Goes back, or to `fallback` when the page was opened directly or loaded again. */
export const goBack = (fallback: Href = '/') =>
  router.canGoBack() ? router.back() : router.replace(fallback);
