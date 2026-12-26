import { withTour } from '@/features/tour/Tour';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AiState } from '@/features/server/AiState';
import { AiWarning } from '@/features/server/AiWarning';
import { ConnectPhone } from '@/features/server/ConnectPhone';
import { Backup, Health } from '@/features/server/Health';
import { Messages } from '@/features/server/Messages';
import { ServerSettings } from '@/features/server/ServerSettings';
import { TestAi } from '@/features/server/TestAi';
import { UpdateNotice } from '@/features/server/UpdateNotice';
import { useServerInfo } from '@/features/server/use-server-info';
import { failureText } from '@/lib/failure-text';
import { formatMonth } from '@/lib/format';
import { BackButton, ListRow, LoadFailed, Screen, Section, Spot, Text } from '@/ui';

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
          {info.newReport === undefined ? null : (
            <View>
              <ListRow
                label={t('report.title')}
                value={info.newReport ? formatMonth(`${info.newReport}-01`) : undefined}
                onPress={() => router.push('/settings/report')}
              />
            </View>
          )}
          {info.messagesTo === undefined ? null : <Messages host={info.messagesTo} />}
          <ServerSettings info={info} change={change} />
          <Section title={t('serverAdmin.phone')}>
            <ConnectPhone publicUrl={info.publicUrl} />
          </Section>
          <Spot name="server.ai">
            <Section title={t('ai.title')}>
              <AiState model={info.ai} />
              {info.health?.aiWarnings ? <AiWarning warnings={info.health.aiWarnings} /> : null}
              {info.ai && info.health ? <TestAi /> : null}
              {info.ai && info.health ? (
                <ListRow
                  label={t('aiUsage.title')}
                  onPress={() => router.push('/settings/ai-usage')}
                />
              ) : null}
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
