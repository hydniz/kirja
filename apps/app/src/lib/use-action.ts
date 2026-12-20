import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError, type FailureCode } from '@/data/api-client';

/** Runs something that can fail and provides the state a form needs. */
export function useAction() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<FailureCode | null>(null);

  async function run(action: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setCode(null);
    try {
      await action();
      return true;
    } catch (error) {
      if (!(error instanceof RequestError)) console.error(error);
      setCode(error instanceof RequestError ? error.code : 'internal');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    run,
    busy,
    code,
    error: code ? t(`errors.${code}`) : undefined,
    reset: () => setCode(null),
  };
}
