import type { ServerHealth } from '@kirja/contracts';
import { backupState, isDiskFull } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { formatAgo, formatBytes, formatMoment } from '@/lib/format';
import { space } from '@/theme/tokens';
import { ListRow, Notice, Section, Spot, Text } from '@/ui';
import { Command } from './Command';

const LOGS = './kirja.sh logs';
const EVERY_NIGHT = './kirja.sh schedule';
const NOW = './kirja.sh backup';
const SECOND_PLACE = './kirja.sh copy /mnt/disk/kirja';

/** Whether the server has room and what went wrong lately. */
export function Health({ health, version }: { health: ServerHealth; version: string }) {
  const { t } = useTranslation();
  const { databaseBytes, freeBytes, totalBytes, photos, problems, startedAt } = health;
  return (
    <Spot name="server.health">
      <Section title={t('serverAdmin.health')}>
        {isDiskFull(freeBytes) ? <Notice text={t('serverAdmin.littleSpace')} /> : null}
        <View>
          <ListRow label={t('serverAdmin.runningSince')} value={formatAgo(startedAt)} />
          <ListRow label="Kirja" value={version} />
          {freeBytes === null || totalBytes === null ? null : (
            <ListRow
              label={t('serverAdmin.freeSpace')}
              value={t('serverAdmin.ofSpace', {
                free: formatBytes(freeBytes),
                total: formatBytes(totalBytes),
              })}
            />
          )}
          {databaseBytes === null ? null : (
            <ListRow label={t('serverAdmin.database')} value={formatBytes(databaseBytes)} />
          )}
          <ListRow label={t('recipe.photos')} value={String(photos)} />
        </View>
        {problems.length === 0 ? (
          <Text color="inkMuted">{t('serverAdmin.noProblems')}</Text>
        ) : (
          <View style={styles.problems}>
            {problems.map(({ kind, count, lastAt }) => (
              <View key={kind}>
                <Text>{t(`serverAdmin.problems.${kind}`)}</Text>
                <Text variant="small" color="inkMuted">
                  {t('serverAdmin.problemCount', { count, time: formatMoment(lastAt) })}
                </Text>
              </View>
            ))}
            <Text>{t('serverAdmin.moreInLogs')}</Text>
            <Command text={LOGS} />
          </View>
        )}
      </Section>
    </Spot>
  );
}

/** When the last backup was made, and how to have one every night. */
export function Backup({ health }: { health: ServerHealth }) {
  const { t } = useTranslation();
  const state = backupState(health.lastBackupAt);
  const { lastBackupAt, nightly } = health;
  return (
    <Spot name="server.backup">
      <Section title={t('serverAdmin.backup')}>
        {state === 'none' || lastBackupAt === null ? (
          <Notice text={t('serverAdmin.noBackup')} />
        ) : state === 'old' ? (
          <Notice text={t('serverAdmin.oldBackup', { time: formatAgo(lastBackupAt) })} />
        ) : (
          <Text>{t('serverAdmin.lastBackup', { time: formatAgo(lastBackupAt) })}</Text>
        )}
        {nightly?.problem ? <Notice text={t(`serverAdmin.nightly.${nightly.problem}`)} /> : null}
        {nightly?.checkedAt ? (
          <Text>
            {t('serverAdmin.backupChecked', {
              time: formatAgo(nightly.checkedAt),
              recipes: nightly.recipes ?? 0,
              photos: nightly.photos ?? 0,
            })}
          </Text>
        ) : null}
        {nightly?.copiedAt ? (
          <Text>{t('serverAdmin.backupCopied', { time: formatAgo(nightly.copiedAt) })}</Text>
        ) : null}
        {state === 'fine' ? null : (
          <>
            <Text>{t('serverAdmin.backupNightly')}</Text>
            <Command text={EVERY_NIGHT} />
          </>
        )}
        <Text>{t('serverAdmin.backupNow')}</Text>
        <Command text={NOW} />
        {nightly?.copiedAt ? null : (
          <>
            <Text>{t('serverAdmin.backupSecond')}</Text>
            <Command text={SECOND_PLACE} />
          </>
        )}
        <Text variant="small" color="inkMuted">
          {t('serverAdmin.backupElsewhere')}
        </Text>
      </Section>
    </Spot>
  );
}

const styles = StyleSheet.create({ problems: { gap: space.md } });
