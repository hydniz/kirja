import { api, type AiUsageChange, type AiUsageOverview } from '@kirja/contracts';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/features/session/AppProvider';
import { toFailure, type Failure } from '@/lib/failure-text';

/** Tokens and cost of a month, for admins. Null until they are loaded. */
export function useAiUsage() {
  const { api: client } = useApp();
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [usage, setUsage] = useState<AiUsageOverview | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(
    () =>
      client.call(api.adminAiUsage, { query: month ? { month } : {} }).then(
        (result) => {
          setUsage(result);
          setFailure(null);
        },
        (reason: unknown) => setFailure(toFailure(reason)),
      ),
    [client, month],
  );
  useEffect(() => void load(), [load]);
  const change = async (body: AiUsageChange) => {
    await client.call(api.adminChangeAiUsage, { body });
    await load();
  };
  return { usage, failure, load, change, showMonth: setMonth };
}
