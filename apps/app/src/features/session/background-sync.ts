import { addNetworkStateListener } from 'expo-network';
import { AppState } from 'react-native';
import type { Runtime } from './runtime';

const AFTER_WRITE_MS = 1200;
const EVERY_MS = 60_000;

/** Syncs after changes, when the app comes to the front, when the network is back, and regularly. */
export function startBackgroundSync({ db, sync, getSession }: Runtime): () => void {
  const request = (delay = 0) => {
    if (getSession().user) sync.request(delay);
  };
  const stopOutbox = db.subscribe(new Set(['outbox']), () => {
    // Confirming sent rows changes the outbox as well.
    if (!sync.status().running) request(AFTER_WRITE_MS);
  });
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
