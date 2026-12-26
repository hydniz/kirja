import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { failureText, toFailure, type Failure } from './failure-text';

/** Runs something that can fail and provides the state a form needs. */
export function useAction() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  async function run(action: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setFailure(null);
    try {
      await action();
      return true;
    } catch (error) {
      setFailure(toFailure(error));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    run,
    busy,
    code: failure?.code ?? null,
    error: failure ? failureText(t, failure) : undefined,
    reset: () => setFailure(null),
  };
}
