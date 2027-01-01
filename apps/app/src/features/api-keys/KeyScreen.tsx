import { api, type ApiKey } from '@kirja/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Command } from '@/features/server/Command';
import { useApp } from '@/features/session/AppProvider';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { failureText } from '@/lib/failure-text';
import { formatDate } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Confirm, LoadFailed, Notice, Section, Text } from '@/ui';
import { draftOf, emptyDraft } from './access';
import { KeyForm } from './KeyForm';
import { useApiKeys, useServerAddress } from './use-api-keys';

const toList = () => router.dismissTo('/settings/api-keys');

/** A new key, or one that is changed. */
export function KeyScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api: client } = useApp();
  const { loaded, failure, load } = useApiKeys();
  const [secret, setSecret] = useState<string | null>(null);

  if (secret) return <Secret secret={secret} />;
  const isNew = id === 'new';
  const key = loaded?.keys.find((known) => known.id === id);
  const title = isNew ? t('apiKeys.newTitle') : (key?.name ?? t('apiKeys.title'));
  if (!loaded || (!isNew && !key)) {
    return (
      <SettingsPage title={title}>
        {failure || loaded ? (
          <LoadFailed
            text={failure ? failureText(t, failure) : t('errors.not_found')}
            onRetry={() => void load()}
          />
        ) : null}
      </SettingsPage>
    );
  }
  return (
    <SettingsPage title={title}>
      <KeyForm
        key={id}
        initial={key ? draftOf(key) : emptyDraft}
        address={loaded.address}
        action={t(isNew ? 'apiKeys.create' : 'common.save')}
        onSave={async (body, leave) => {
          if (key) {
            await client.call(api.updateApiKey, { params: { id: key.id }, body });
            leave(toList);
          } else {
            const created = await client.call(api.createApiKey, { body });
            leave(() => setSecret(created.secret));
          }
        }}
      />
      {key ? <Manage apiKey={key} onChange={load} onReplace={setSecret} /> : null}
    </SettingsPage>
  );
}

function Manage({
  apiKey,
  onChange,
  onReplace,
}: {
  apiKey: ApiKey;
  onChange: () => Promise<void>;
  onReplace: (secret: string) => void;
}) {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const [asking, setAsking] = useState<'replace' | 'remove' | null>(null);
  const { run, busy, error } = useAction();
  const params = { id: apiKey.id };
  const close = () => setAsking(null);
  return (
    <Section title={t('apiKeys.manage')}>
      <Text color="inkMuted">
        {t('apiKeys.about', { hint: apiKey.hint, date: formatDate(apiKey.createdAt) })}
      </Text>
      {error ? (
        <Text color="danger" role="alert">
          {error}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        <Button
          icon={apiKey.isPaused ? 'play' : 'pause'}
          label={t(apiKey.isPaused ? 'apiKeys.resume' : 'apiKeys.pause')}
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await client.call(api.updateApiKey, { params, body: { isPaused: !apiKey.isPaused } });
              await onChange();
            })
          }
        />
        <Button
          icon="restart"
          label={t('apiKeys.replace')}
          disabled={busy}
          onPress={() => setAsking('replace')}
        />
        <Button
          icon="trash"
          label={t('common.delete')}
          disabled={busy}
          onPress={() => setAsking('remove')}
        />
      </View>
      <Confirm
        open={asking === 'replace'}
        onClose={close}
        title={t('apiKeys.replaceTitle')}
        text={t('apiKeys.replaceText')}
        action={t('apiKeys.replace')}
        onConfirm={async () => {
          await run(async () =>
            onReplace((await client.call(api.replaceApiKey, { params })).secret),
          );
          close();
        }}
      />
      <Confirm
        open={asking === 'remove'}
        onClose={close}
        title={t('apiKeys.removeTitle', { name: apiKey.name })}
        text={t('apiKeys.removeText')}
        action={t('common.delete')}
        onConfirm={async () => {
          const isGone = await run(async () => {
            await client.call(api.removeApiKey, { params });
          });
          close();
          if (isGone) toList();
        }}
      />
    </Section>
  );
}

/** The only time a key is shown. A page of its own, so that no tap beside it closes it. */
function Secret({ secret }: { secret: string }) {
  const { t } = useTranslation();
  const address = useServerAddress();
  return (
    <SettingsPage title={t('apiKeys.secretTitle')}>
      <Notice text={t('apiKeys.secretText')} />
      <Command text={secret} />
      <Section title={t('apiKeys.try')}>
        <Command text={`curl -H "Authorization: Bearer ${secret}" ${address}/api/v1/key`} />
      </Section>
      <View style={styles.buttons}>
        <Button size="large" kind="primary" label={t('common.done')} onPress={toList} />
      </View>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
