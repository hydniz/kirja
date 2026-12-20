import { addNetworkStateListener } from 'expo-network';
import { AppState } from 'react-native';
import type { Runtime } from './runtime';

const AFTER_WRITE_MS = 1200;
const EVERY_MS = 60_000;

/** Syncs after changes, when the app comes to the front, when the network is back, and regularly. */
export function startBackgroundSync({ sync, getSession }: Runtime): () => void {
  const request = (delay = 0) => {
    if (getSession().user) sync.request(delay);
  };
  const stopOutbox = sync.followChanges(AFTER_WRITE_MS, () => getSession().user !== null);
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') request();
  });
  const network = addNetworkStateListener(({ isConnected }) => {
    if (isConnected) request();
  });
  const timer = setInterval(() => {
    if (AppState.currentState === 'active') request();
  }, EVERY_MS);
  request();
  return () => {
    stopOutbox();
    appState.remove();
    network.remove();
    clearInterval(timer);
  };
}
