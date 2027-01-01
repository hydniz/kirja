import { api, type ApiKey } from '@kirja/contracts';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useApp } from '@/features/session/AppProvider';
import { isWeb } from '@/lib/platform';
import { toFailure, type Failure } from '@/lib/failure-text';

interface Keys {
  keys: ApiKey[];
  /** Where this device is seen from, null when the server cannot tell. */
  address: string | null;
}

/** Keys are only on the server. They are read again whenever the page comes back. */
export function useApiKeys() {
  const { api: client } = useApp();
  const [loaded, setLoaded] = useState<Keys | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(
    () =>
      client.call(api.apiKeys).then(
        (result) => {
          setLoaded(result);
          setFailure(null);
        },
        (reason: unknown) => setFailure(toFailure(reason)),
      ),
    [client],
  );
  useFocusEffect(useCallback(() => void load(), [load]));
  return { loaded, failure, load };
}

/** Where programs reach this server. */
export function useServerAddress(): string {
  const { api: client } = useApp();
  return (isWeb ? window.location.origin : client.baseUrl).replace(/\/$/, '');
}
