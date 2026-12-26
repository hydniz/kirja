import { useTranslation } from 'react-i18next';
import { AiState } from '@/features/server/AiState';
import { ConnectPhone } from '@/features/server/ConnectPhone';
import { ServerSettings } from '@/features/server/ServerSettings';
import { UpdateNotice } from '@/features/server/UpdateNotice';
import { useServerInfo } from '@/features/server/use-server-info';
import { failureText } from '@/lib/failure-text';
import { BackButton, LoadFailed, Screen, Section, Text } from '@/ui';

/** What admins decide about the server. Only with a connection. */
export default function ServerScreen() {
  const { t } = useTranslation();
  const { info, failure, load, change } = useServerInfo();
  return (
    <Screen title={t('serverAdmin.title')} before={<BackButton fallback="/settings" />}>
      {failure ? <LoadFailed text={failureText(t, failure)} onRetry={() => void load()} /> : null}
      {info ? (
        <>
          {info.update ? <UpdateNotice release={info.update} /> : null}
          <ServerSettings info={info} change={change} />
          <Section title={t('serverAdmin.phone')}>
            <ConnectPhone publicUrl={info.publicUrl} />
          </Section>
          <Section title={t('ai.title')}>
            <AiState model={info.ai} />
          </Section>
          <Text variant="small" color="inkMuted">
            {t('serverAdmin.version', { version: info.version })}
          </Text>
        </>
      ) : null}
    </Screen>
  );
}
