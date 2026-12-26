import { useTranslation } from 'react-i18next';
import { AiLimits } from '@/features/server/AiLimits';
import { AiPrices } from '@/features/server/AiPrices';
import { AiUsage } from '@/features/server/AiUsage';
import { useAiUsage } from '@/features/server/use-ai-usage';
import { failureText } from '@/lib/failure-text';
import { BackButton, LoadFailed, Screen } from '@/ui';

/** What AI costs and how much of it may be used. Only for admins, with a connection. */
export default function AiUsageScreen() {
  const { t } = useTranslation();
  const { usage, failure, load, change, showMonth } = useAiUsage();
  return (
    <Screen title={t('aiUsage.title')} before={<BackButton fallback="/settings/server" />}>
      {failure ? <LoadFailed text={failureText(t, failure)} onRetry={() => void load()} /> : null}
      {usage ? (
        <>
          <AiUsage usage={usage} onMonth={showMonth} />
          <AiLimits usage={usage} change={change} />
          <AiPrices usage={usage} change={change} />
        </>
      ) : null}
    </Screen>
  );
}
