import { api, type ServerInfo } from '@kirja/contracts';
import { useCallback, useEffect, useState } from 'react';
import { useApp, useUser } from '@/features/session/AppProvider';
import { toFailure, type Failure } from '@/lib/failure-text';

type Changes = Partial<Pick<ServerInfo, 'name' | 'registration' | 'checkUpdates'>>;

/** Settings of the server, for admins only. Null until they are loaded. */
export function useServerInfo() {
  const { api: client } = useApp();
  const { isAdmin } = useUser();
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(
    () =>
      client.call(api.adminServer).then(
        (result) => {
          setInfo(result);
          setFailure(null);
        },
        (reason: unknown) => setFailure(toFailure(reason)),
      ),
    [client],
  );
  useEffect(() => {
    if (isAdmin) void load();
  }, [load, isAdmin]);
  const change = async (body: Changes) =>
    setInfo(await client.call(api.adminUpdateServer, { body }));
  return { info, failure, load, change };
}
