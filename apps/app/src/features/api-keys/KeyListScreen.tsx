import type { ApiKey } from '@kirja/contracts';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { failureText } from '@/lib/failure-text';
import { formatAgo } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { space } from '@/theme/tokens';
import { Button, ListRow, LoadFailed, Section, Text, type ListRowProps } from '@/ui';
import { knownPermissions, permissionTitle } from './access';
import { useApiKeys, useServerAddress } from './use-api-keys';

/** All keys of the person, with what they may read and whether anyone uses them. */
export function KeyListScreen() {
  const { t } = useTranslation();
  const { loaded, failure, load } = useApiKeys();
  const create = () => router.push('/settings/api-keys/new');
  return (
    <SettingsPage
      title={t('apiKeys.title')}
      help={t('apiKeys.help')}
      actions={
        loaded && loaded.keys.length > 0 ? (
          <Button icon="plus" label={t('apiKeys.new')} onPress={create} />
        ) : null
      }
    >
      {failure ? <LoadFailed text={failureText(t, failure)} onRetry={() => void load()} /> : null}
      {loaded?.keys.length === 0 ? (
        <View style={styles.intro}>
          <Text>{t('apiKeys.intro')}</Text>
          <View style={styles.row}>
            <Button
              kind="primary"
              size="large"
              icon="plus"
              label={t('apiKeys.new')}
              onPress={create}
            />
          </View>
        </View>
      ) : null}
      <View>
        {loaded?.keys.map((key) => (
          <KeyRow key={key.id} apiKey={key} />
        ))}
      </View>
      <Documentation />
    </SettingsPage>
  );
}

function KeyRow({ apiKey }: { apiKey: ApiKey }) {
  const { t } = useTranslation();
  const now = useNow(60_000);
  const { expiresAt, isPaused, lastUsedAt } = apiKey;
  const state: Pick<ListRowProps, 'value' | 'attention'> =
    expiresAt !== null && expiresAt <= now
      ? { value: t('apiKeys.expired'), attention: true }
      : isPaused
        ? { value: t('apiKeys.paused'), attention: true }
        : {
            value:
              lastUsedAt === null
                ? t('apiKeys.neverUsed')
                : t('apiKeys.used', { when: formatAgo(lastUsedAt, now) }),
          };
  return (
    <ListRow
      icon="lock"
      label={apiKey.name}
      detail={knownPermissions(apiKey)
        .map((permission) => permissionTitle(t, permission))
        .join(', ')}
      {...state}
      onPress={() => router.push(`/settings/api-keys/${apiKey.id}`)}
    />
  );
}

function Documentation() {
  const { t, i18n } = useTranslation();
  const address = useServerAddress();
  return (
    <Section title={t('apiKeys.docs')}>
      <Text color="inkMuted">{t('apiKeys.docsText')}</Text>
      <View style={styles.row}>
        <Button
          icon="document"
          label={t('apiKeys.openDocs')}
          onPress={() => void Linking.openURL(`${address}/api/docs?lang=${i18n.language}`)}
        />
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
});
