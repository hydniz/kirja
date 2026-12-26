import { api, MIN_PASSWORD_LENGTH } from '@kirja/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp, useSession } from '@/features/session/AppProvider';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Input, Screen, Text } from '@/ui';

/** Target of the links that admins hand out to people who forgot their password. */
export default function PasswordScreen() {
  const { t } = useTranslation();
  const { code } = useLocalSearchParams<{ code: string }>();
  const runtime = useApp();
  const { user } = useSession();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const { run, busy, error } = useAction();
  const tooShort = password !== '' && password.length < MIN_PASSWORD_LENGTH;

  const save = () =>
    run(async () => {
      if (password.length < MIN_PASSWORD_LENGTH) return;
      const body = { code, newPassword: password };
      const { email } = await runtime.api.call(api.redeemPasswordLink, { body });
      setDone(true);
      // Someone else may be using this device, their data stays.
      if (user) return;
      const signIn = { email, password };
      await runtime.enter(await runtime.api.call(api.login, { body: signIn }), true);
      router.replace('/');
    });

  return (
    <Screen title={t('passwordLink.title')}>
      <View style={styles.form}>
        {done ? (
          <Text role="status">{t('passwordLink.done')}</Text>
        ) : (
          <Input
            label={t('account.newPassword')}
            value={password}
            onChangeText={setPassword}
            autoComplete="new-password"
            secureTextEntry
            error={tooShort ? t('account.tooShort', { count: MIN_PASSWORD_LENGTH }) : undefined}
            returnKeyType="go"
            onSubmitEditing={() => void save()}
          />
        )}
        {error ? (
          <Text color="accent" role="alert">
            {error}
          </Text>
        ) : null}
        {done ? (
          <Button
            size="large"
            kind="primary"
            label={t('passwordLink.open')}
            disabled={busy}
            onPress={() => router.replace('/')}
          />
        ) : (
          <Button
            size="large"
            kind="primary"
            label={t('common.save')}
            disabled={busy || password.length < MIN_PASSWORD_LENGTH}
            onPress={() => void save()}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { maxWidth: 440, gap: space.lg } });
