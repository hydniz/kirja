import { api, type ServerInfo } from '@kirja/contracts';
import { useEffect, useState } from 'react';
import { useApp, useUser } from '@/features/session/AppProvider';

type Changes = Partial<Pick<ServerInfo, 'name' | 'registration' | 'checkUpdates'>>;

/** Settings of the server, for admins only. Undefined while loading, null without a connection. */
export function useServerInfo() {
  const { api: client } = useApp();
  const { isAdmin } = useUser();
  const [info, setInfo] = useState<ServerInfo | null>();
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    client.call(api.adminServer).then(
      (result) => active && setInfo(result),
      () => active && setInfo(null),
    );
    return () => {
      active = false;
    };
  }, [client, isAdmin]);
  const change = async (body: Changes) =>
    setInfo(await client.call(api.adminUpdateServer, { body }));
  return { info, change };
}
