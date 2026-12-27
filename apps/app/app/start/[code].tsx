import { api } from '@kirja/contracts';
import { parseServerAddress } from '@kirja/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp, useSession } from '@/features/session/AppProvider';
import { OpenInApp } from '@/features/session/OpenInApp';
import { ServerForm } from '@/features/session/ServerForm';
import { isWeb } from '@/lib/platform';
import { useAction } from '@/lib/use-action';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Screen, Text } from '@/ui';

/**
 * Target of the code for an account someone else set up. It signs in with one tap and not by
 * itself: apps that preview a link would use the code up.
 */
export default function StartScreen() {
  const { t } = useTranslation();
  const { code, server } = useLocalSearchParams<{ code: string; server?: string }>();
  const runtime = useApp();
  const { user } = useSession();
  const { changeDisplay } = useTheme();
  const { run, busy, error } = useAction();
  const [address, setAddress] = useState(runtime.api.baseUrl);
  const isOther = server !== undefined && parseServerAddress(server) !== address;
  const needsServer = !isWeb && !user && (address === '' || isOther);

  const start = () =>
    run(async () => {
      const { display, ...answer } = await runtime.api.call(api.start, { body: { code } });
      changeDisplay(display);
      await runtime.enter(answer, true);
      router.replace('/');
    });

  return (
    <Screen title={t('helped.welcome')}>
      <View style={styles.page}>
        {user ? (
          <>
            <Text>{t('helped.taken', { name: user.displayName })}</Text>
            <Button size="large" label={t('helped.open')} onPress={() => router.replace('/')} />
          </>
        ) : needsServer ? (
          <ServerForm
            initial={server ?? ''}
            onConnect={(next) => {
              runtime.connect(next);
              setAddress(next);
            }}
          />
        ) : (
          <>
            <Text variant="heading" role="none">
              {t('helped.ready')}
            </Text>
            {error ? (
              <Text color="accent" role="alert">
                {error}
              </Text>
            ) : null}
            <Button
              size="large"
              kind="primary"
              label={t('helped.start')}
              disabled={busy}
              onPress={() => void start()}
            />
            <OpenInApp path={`start/${code}`} />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ page: { maxWidth: 440, gap: space.lg } });
