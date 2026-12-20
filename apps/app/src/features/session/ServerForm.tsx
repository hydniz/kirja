import { API_VERSION, type MetaResponse } from '@kirja/contracts';
import { compareVersions, isUnprotectedAddress, parseServerAddress } from '@kirja/core';
import Constants from 'expo-constants';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { RequestError } from '@/data/api-client';
import { space } from '@/theme/tokens';
import { Button, Input, Notice, Text } from '@/ui';
import { Runtime } from './runtime';

const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

export function versionProblem(meta: MetaResponse) {
  if (compareVersions(APP_VERSION, meta.minClientVersion) < 0) return 'server.updateApp' as const;
  if (meta.apiVersion < API_VERSION) return 'server.updateServer' as const;
  if (meta.apiVersion > API_VERSION) return 'server.updateApp' as const;
  return null;
}

interface ServerFormProps {
  initial: string;
  onConnect: (address: string, meta: MetaResponse) => Promise<void> | void;
}

/** Asks for the address of the server and shows what answers there before using it. */
export function ServerForm({ initial, onConnect }: ServerFormProps) {
  const { t } = useTranslation();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [found, setFound] = useState<{ address: string; meta: MetaResponse } | null>(null);
  const problem = found ? versionProblem(found.meta) : null;

  async function test() {
    const address = parseServerAddress(text);
    if (!address) return setError(t('server.invalid'));
    setBusy(true);
    setError(undefined);
    try {
      setFound({ address, meta: await Runtime.inspect(address) });
    } catch (failure) {
      const reached = failure instanceof RequestError && failure.code !== 'offline';
      setError(t(reached ? 'server.notKirja' : 'server.unreachable'));
    }
    setBusy(false);
  }

  return (
    <View style={styles.form}>
      <Input
        label={t('server.address')}
        value={text}
        error={error}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="url"
        returnKeyType="go"
        onChangeText={(value) => {
          setText(value);
          setFound(null);
          setError(undefined);
        }}
        onSubmitEditing={() => void test()}
      />
      {found ? (
        <>
          <View style={styles.found}>
            <Text variant="bodyBold">{found.meta.name}</Text>
            <Text color="inkMuted">{found.meta.version}</Text>
            <Text color="inkMuted">
              {t(found.meta.features.ai ? 'server.withAi' : 'server.withoutAi')}
            </Text>
          </View>
          {isUnprotectedAddress(found.address) ? <Notice text={t('server.unprotected')} /> : null}
          {problem ? <Notice text={t(problem)} /> : null}
        </>
      ) : null}
      <Button
        size="large"
        kind="primary"
        label={t(found ? 'server.use' : 'server.test')}
        disabled={busy || text.trim() === '' || problem !== null}
        onPress={() => {
          if (found) void onConnect(found.address, found.meta);
          else void test();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  found: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
