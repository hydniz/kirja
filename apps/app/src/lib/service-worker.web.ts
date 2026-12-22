/** Keeps the app itself in the browser, so it starts without a network. The data is there anyway. */
export function keepForOffline() {
  if (__DEV__ || !('serviceWorker' in navigator)) return;
  // Browsers refuse this without https, for example in a home network. The app works the same then.
  navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}
