import type { ServerInfo } from '@kirja/contracts';
import { backupState, isDiskFull } from '@kirja/core';
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { UpdateNotice } from '@/features/server/UpdateNotice';
import type { ServerPart } from '@/features/server/parts';
import { useServerInfo } from '@/features/server/use-server-info';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { withTour } from '@/features/tour/Tour';
import { failureText } from '@/lib/failure-text';
import { formatAgo, formatBytes, formatMonth } from '@/lib/format';
import { ListRow, LoadFailed, Section, Spot, Text, type ListRowProps } from '@/ui';

/** What admins look after, each with how it is going. Only with a connection. */
export default withTour('server', ServerScreen);

function ServerScreen() {
  const { t } = useTranslation();
  const { info, failure, load } = useServerInfo();
  return (
    <SettingsPage title={t('serverAdmin.title')} help={t('serverAdmin.help')}>
      {failure ? <LoadFailed text={failureText(t, failure)} onRetry={() => void load()} /> : null}
      {info ? <Parts info={info} /> : null}
    </SettingsPage>
  );
}

function Parts({ info }: { info: ServerInfo }) {
  const { t } = useTranslation();
  const { health, update } = info;
  return (
    <>
      {update ? <UpdateNotice release={update} /> : null}
      <Section title={t('serverAdmin.operation')}>
        <View>
          {health ? (
            <Spot name="server.health">
              <Part
                part="health"
                label={t('serverAdmin.health')}
                value={
                  isDiskFull(health.freeBytes)
                    ? t('serverAdmin.hint.space')
                    : health.problems.length > 0
                      ? t('serverAdmin.hasProblems')
                      : health.freeBytes === null
                        ? undefined
                        : t('serverAdmin.free', { free: formatBytes(health.freeBytes) })
                }
                attention={isDiskFull(health.freeBytes) || health.problems.length > 0}
              />
            </Spot>
          ) : null}
          {health ? (
            <Spot name="server.backup">
              <Part part="backup" label={t('serverAdmin.backup')} {...backupValue(t, health)} />
            </Spot>
          ) : null}
          {info.messagesTo === undefined ? null : (
            <Part
              part="messages"
              label={t('messages.title')}
              value={info.messagesTo ?? t('serverAdmin.off')}
            />
          )}
          {info.newReport === undefined ? null : (
            <ListRow
              label={t('report.title')}
              value={info.newReport ? formatMonth(`${info.newReport}-01`) : undefined}
              onPress={() => router.push('/settings/report')}
            />
          )}
        </View>
      </Section>
      <Section title={t('serverAdmin.access')}>
        <View>
          <Part part="access" label={t('serverAdmin.accessTitle')} />
          <Part part="phone" label={t('serverAdmin.phone')} />
        </View>
      </Section>
      <Spot name="server.ai">
        <Section title={t('ai.title')}>
          <View>
            <Part
              part="ai"
              label={t('serverAdmin.aiTitle')}
              value={info.ai ?? t('serverAdmin.off')}
            />
            {info.ai && health ? (
              <ListRow
                label={t('aiUsage.title')}
                value={hasAiWarning(health) ? t('serverAdmin.hint.aiLimit') : undefined}
                attention
                onPress={() => router.push('/settings/ai-usage')}
              />
            ) : null}
          </View>
        </Section>
      </Spot>
      {health ? null : (
        <Text variant="small" color="inkMuted">
          {t('serverAdmin.version', { version: info.version })}
        </Text>
      )}
    </>
  );
}

function Part({ part, ...props }: { part: ServerPart } & Omit<ListRowProps, 'onPress'>) {
  return (
    <ListRow
      {...props}
      onPress={() => router.push({ pathname: '/settings/server/[part]', params: { part } })}
    />
  );
}

type Health = NonNullable<ServerInfo['health']>;

function backupValue(
  t: TFunction,
  { lastBackupAt, nightly }: Health,
): Pick<ListRowProps, 'value' | 'attention'> {
  if (backupState(lastBackupAt) !== 'fine' || nightly?.problem || lastBackupAt === null) {
    return { value: t('serverAdmin.check'), attention: true };
  }
  return { value: formatAgo(lastBackupAt) };
}

const hasAiWarning = ({ aiWarnings }: Health) =>
  !!aiWarnings && (aiWarnings.server !== null || aiWarnings.people.length > 0);
