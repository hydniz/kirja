import { withTour } from '@/features/tour/Tour';
import { useTranslation } from 'react-i18next';
import { AiState } from '@/features/server/AiState';
import { ConnectPhone } from '@/features/server/ConnectPhone';
import { Backup, Health } from '@/features/server/Health';
import { ServerSettings } from '@/features/server/ServerSettings';
import { TestAi } from '@/features/server/TestAi';
import { UpdateNotice } from '@/features/server/UpdateNotice';
import { useServerInfo } from '@/features/server/use-server-info';
import { failureText } from '@/lib/failure-text';
import { BackButton, LoadFailed, Screen, Section, Spot, Text } from '@/ui';

/** What admins decide about the server. Only with a connection. */
export default withTour('server', ServerScreen);

function ServerScreen() {
  const { t } = useTranslation();
  const { info, failure, load, change } = useServerInfo();
  return (
    <Screen title={t('serverAdmin.title')} before={<BackButton fallback="/settings" />}>
      {failure ? <LoadFailed text={failureText(t, failure)} onRetry={() => void load()} /> : null}
      {info ? (
        <>
          {info.update ? <UpdateNotice release={info.update} /> : null}
          {info.health ? <Health health={info.health} version={info.version} /> : null}
          {info.health ? <Backup health={info.health} /> : null}
          <ServerSettings info={info} change={change} />
          <Section title={t('serverAdmin.phone')}>
            <ConnectPhone publicUrl={info.publicUrl} />
          </Section>
          <Spot name="server.ai">
            <Section title={t('ai.title')}>
              <AiState model={info.ai} />
              {info.ai && info.health ? <TestAi /> : null}
            </Section>
          </Spot>
          {info.health ? null : (
            <Text variant="small" color="inkMuted">
              {t('serverAdmin.version', { version: info.version })}
            </Text>
          )}
        </>
      ) : null}
    </Screen>
  );
}
