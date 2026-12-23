import { useTranslation } from 'react-i18next';
import { AiState } from '@/features/server/AiState';
import { ConnectPhone } from '@/features/server/ConnectPhone';
import { ServerSettings } from '@/features/server/ServerSettings';
import { UpdateNotice } from '@/features/server/UpdateNotice';
import { useServerInfo } from '@/features/server/use-server-info';
import { BackButton, Screen, Section, Text } from '@/ui';

/** What admins decide about the server. Only with a connection. */
export default function ServerScreen() {
  const { t } = useTranslation();
  const { info, change } = useServerInfo();
  return (
    <Screen title={t('serverAdmin.title')} before={<BackButton fallback="/settings" />}>
      {info === null ? <Text color="inkMuted">{t('errors.offline')}</Text> : null}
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
