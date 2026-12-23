import {
  createContext,
  use,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { isWeb } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';
import { startBackgroundSync } from './background-sync';
import { OpenInApp } from './OpenInApp';
import { Runtime } from './runtime';
import { claimDatabase } from './tab-lock';

const RuntimeContext = createContext<Runtime | null>(null);

type State = { step: 'opening' | 'elsewhere' | 'failed' } | { step: 'ready'; runtime: Runtime };

/** After a reload the old page may hold the database file for another moment. */
async function openWithRetry(attempts = 5): Promise<Runtime> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await Runtime.open();
    } catch (error) {
      if (attempt === attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
    }
  }
}

async function start(force: boolean): Promise<State> {
  try {
    if (!(await claimDatabase(force))) return { step: 'elsewhere' };
    return { step: 'ready', runtime: await openWithRetry() };
  } catch (error) {
    console.error('Could not open the local database', error);
    return { step: 'failed' };
  }
}

// Started once per page, effects can run twice during development.
let starting: Promise<State> | null = null;

export function AppProvider({ children, onReady }: { children: ReactNode; onReady: () => void }) {
  const [state, setState] = useState<State>({ step: 'opening' });

  useEffect(() => {
    starting ??= start(false);
    void starting.then(setState);
  }, []);

  const runtime = state.step === 'ready' ? state.runtime : null;
  useEffect(() => (runtime ? startBackgroundSync(runtime) : undefined), [runtime]);
  useEffect(() => {
    if (state.step !== 'opening') onReady();
  }, [state.step, onReady]);

  const takeOver = useCallback(() => {
    setState({ step: 'opening' });
    starting = start(true);
    void starting.then(setState);
  }, []);

  if (state.step === 'opening') return null;
  if (state.step === 'ready') {
    return <RuntimeContext value={state.runtime}>{children}</RuntimeContext>;
  }
  return <Blocked failed={state.step === 'failed'} onRetry={takeOver} />;
}

/** Browsers keep files for a page only over https, or on the machine itself. */
const isInsecure = () => isWeb && !window.isSecureContext;

function Blocked({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  if (failed && isInsecure()) {
    return (
      <View style={styles.blocked}>
        <Text variant="heading">{t('start.insecure')}</Text>
        <Text color="inkMuted">{t('start.insecureHint')}</Text>
        <OpenInApp path={window.location.pathname.slice(1) || 'welcome'} />
      </View>
    );
  }
  return (
    <View style={styles.blocked}>
      <Text variant="heading">{t(failed ? 'start.failed' : 'start.elsewhere')}</Text>
      {failed ? <Text color="inkMuted">{t('start.failedHint')}</Text> : null}
      <View style={styles.row}>
        <Button
          kind="primary"
          label={t(failed ? 'common.retry' : 'start.useHere')}
          onPress={onRetry}
        />
      </View>
    </View>
  );
}

export function useApp(): Runtime {
  const runtime = use(RuntimeContext);
  if (!runtime) throw new Error('useApp needs an AppProvider');
  return runtime;
}

export function useSession() {
  const { subscribe, getSession } = useApp();
  return useSyncExternalStore(subscribe, getSession, getSession);
}

/** The signed-in user. Only for screens that need one. */
export function useUser() {
  const { user } = useSession();
  if (!user) throw new Error('Nobody is signed in');
  return user;
}

export function useSyncStatus() {
  const { sync } = useApp();
  return useSyncExternalStore(sync.subscribe, sync.status, sync.status);
}

const styles = StyleSheet.create({
  blocked: { flex: 1, justifyContent: 'center', gap: space.md, padding: space.xxl, maxWidth: 480 },
  row: { flexDirection: 'row', marginTop: space.sm },
});
