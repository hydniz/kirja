import { api, type ServerReport } from '@kirja/contracts';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { MonthSwitch } from '@/features/server/MonthSwitch';
import { costText } from '@/features/server/AiUsage';
import { useApp } from '@/features/session/AppProvider';
import { failureText, toFailure, type Failure } from '@/lib/failure-text';
import { formatBytes } from '@/lib/format';
import { BackButton, ListRow, LoadFailed, Screen, Section, Text } from '@/ui';

/** How the server did in a month. Opening a month marks its report as read. */
export default function ReportScreen() {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [report, setReport] = useState<ServerReport | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(
    () =>
      client.call(api.adminReport, { query: month ? { month } : {} }).then(
        (result) => {
          setReport(result);
          setFailure(null);
          // The first month in the list is still running. Older ones do not reset the mark.
          if (!month && result.month !== result.months[0]) {
            const body = { reportSeen: result.month };
            client.call(api.adminUpdateServer, { body }).catch(() => {});
          }
        },
        (reason: unknown) => setFailure(toFailure(reason)),
      ),
    [client, month],
  );
  useEffect(() => void load(), [load]);

  return (
    <Screen
      title={t('report.title')}
      help={t('report.help')}
      before={<BackButton fallback="/settings/server" />}
    >
      {failure ? <LoadFailed text={failureText(t, failure)} onRetry={() => void load()} /> : null}
      {report ? (
        <>
          <MonthSwitch month={report.month} months={report.months} onMonth={setMonth} />
          {report.month === report.months[0] ? (
            <Text color="inkMuted">{t('report.running')}</Text>
          ) : null}
          <View>
            <ListRow label={t('report.backups')} value={String(report.backups)} />
            <ListRow label={t('report.failed')} value={String(report.failedBackups)} />
            {report.freeBytes === null ? null : (
              <ListRow label={t('serverAdmin.freeSpace')} value={formatBytes(report.freeBytes)} />
            )}
            {report.ai ? (
              <>
                <ListRow label={t('report.aiRequests')} value={String(report.ai.requests)} />
                <ListRow
                  label={t('report.aiCost')}
                  value={costText(t, report.ai, report.ai.currency)}
                />
              </>
            ) : null}
          </View>
          <Section title={t('report.problems')}>
            {report.problems.length === 0 ? (
              <Text color="inkMuted">{t('report.noProblems')}</Text>
            ) : (
              report.problems.map(({ kind, count }) => (
                <View key={kind}>
                  <Text>{t(`serverAdmin.problems.${kind}`)}</Text>
                  <Text variant="small" color="inkMuted">
                    {t('report.times', { count })}
                  </Text>
                </View>
              ))
            )}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}
