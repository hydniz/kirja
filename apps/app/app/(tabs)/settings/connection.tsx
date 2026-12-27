import { api } from '@kirja/contracts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { countPending } from '@/data/sync-engine';
import { useLive } from '@/data/use-live';
import { useServerFeatures } from '@/features/ai/features';
import { useApp, useSyncStatus } from '@/features/session/AppProvider';
import { RejectedChanges } from '@/features/session/RejectedChanges';
import { ServerForm } from '@/features/session/ServerForm';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { formatMoment } from '@/lib/format';
import { isWeb } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Button, Notice, Section, Sheet, Text } from '@/ui';

/** Whether everything has reached the server, and what this server offers. */
export default function ConnectionScreen() {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t('settings.connection')}>
      <SyncSection />
      <AiSection />
      {isWeb ? null : <ServerSection />}
    </SettingsPage>
  );
}

/** Whether this server offers AI, and how much of the daily limit is used. */
function AiSection() {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const { api: client } = useApp();
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  useEffect(() => {
    if (!features?.ai) return;
    client.call(api.aiUsage).then(setUsage, () => undefined);
  }, [client, features?.ai]);
  if (!features) return null;
  return (
    <Section title={t('ai.title')} help={t('ai.help')}>
      <Text color="inkMuted">
        {features.ai
          ? usage
            ? t('ai.usage', { used: usage.used, limit: usage.limit })
            : t('ai.on')
          : t('ai.off')}
      </Text>
    </Section>
  );
}

function SyncSection() {
  const { t } = useTranslation();
  const { db, sync } = useApp();
  const { running, failure } = useSyncStatus();
  const pending = useLive(['pending'], countPending);
  const last = useLive(['lastSyncedAt'], () => db.readMeta('lastSyncedAt'));
  return (
    <Section
      title={t('sync.title')}
      help={t('sync.help')}
      action={<Button label={t('sync.now')} disabled={running} onPress={() => void sync.run()} />}
    >
      <View style={styles.status}>
        <Text color="inkMuted">
          {failure
            ? t(
                failure === 'offline'
                  ? 'sync.offline'
                  : failure === 'internal'
                    ? 'sync.failed'
                    : `errors.${failure}`,
              )
            : last
              ? t('sync.last', { time: formatMoment(last) })
              : t('sync.never')}
        </Text>
        {pending ? <Text color="inkMuted">{t('sync.pending', { count: pending })}</Text> : null}
      </View>
      <RejectedChanges />
    </Section>
  );
}

function ServerSection() {
  const { t } = useTranslation();
  const runtime = useApp();
  const [open, setOpen] = useState(false);
  const pending = useLive(['pending'], countPending);
  return (
    <Section
      title={t('server.title')}
      help={t('server.help')}
      action={<Button label={t('server.change')} onPress={() => setOpen(true)} />}
    >
      <Text color="inkMuted">{runtime.api.baseUrl}</Text>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('server.change')}>
        <View style={styles.sheet}>
          <Notice text={t(pending ? 'server.losePending' : 'server.loseLocal')} />
          <ServerForm
            initial=""
            onConnect={async (address) => {
              await runtime.sync.run();
              await runtime.api.call(api.logout).catch(() => undefined);
              await runtime.leave();
              runtime.connect(address);
            }}
          />
        </View>
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  sheet: { gap: space.lg, paddingTop: space.xs },
});
