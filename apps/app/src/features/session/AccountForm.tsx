import { api, MIN_PASSWORD_LENGTH, type MetaResponse } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Input, Tabs, Text } from '@/ui';
import { useApp } from './AppProvider';

type Mode = 'signIn' | 'register';

interface AccountFormProps {
  registration: MetaResponse['features']['registration'];
  initialMode?: Mode;
  initialEmail?: string;
  /** From an invite link. */
  inviteCode?: string;
  onDone?: () => void;
}

export function AccountForm({
  registration,
  initialMode = 'signIn',
  initialEmail = '',
  inviteCode = '',
  onDone,
}: AccountFormProps) {
  const { t, i18n } = useTranslation();
  const runtime = useApp();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState(inviteCode);
  const { run, busy, error, reset } = useAction();
  const registering = mode === 'register';
  const needsCode = registration === 'invite' || inviteCode !== '';
  const tooShort = registering && password !== '' && password.length < MIN_PASSWORD_LENGTH;
  const complete =
    /^\S+@\S+\.\S+$/.test(email.trim()) &&
    password !== '' &&
    !tooShort &&
    (!registering || (name.trim() !== '' && (!needsCode || code.trim() !== '')));

  const submit = () =>
    run(async () => {
      if (!complete) return;
      if (registering) {
        const answer = await runtime.api.call(api.register, {
          body: {
            email: email.trim(),
            password,
            displayName: name.trim(),
            locale: i18n.language === 'de' ? 'de' : 'en',
            ...(code.trim() ? { inviteCode: code.trim() } : {}),
          },
        });
        await runtime.enter(answer, false);
      } else {
        const body = { email: email.trim(), password };
        await runtime.enter(await runtime.api.call(api.login, { body }), true);
      }
      onDone?.();
    });

  return (
    <View style={styles.form}>
      {registration === 'closed' ? null : (
        <Tabs
          label={t('account.mode')}
          value={mode}
          options={[
            { value: 'signIn', label: t('account.signIn') },
            { value: 'register', label: t('account.register') },
          ]}
          onChange={(next) => {
            setMode(next);
            reset();
          }}
        />
      )}
      {registering ? (
        <Input
          label={t('account.name')}
          value={name}
          onChangeText={setName}
          autoComplete="name"
          maxLength={80}
        />
      ) : null}
      <Input
        label={t('account.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        inputMode="email"
      />
      <Input
        label={t('account.password')}
        value={password}
        onChangeText={setPassword}
        autoComplete={registering ? 'new-password' : 'current-password'}
        secureTextEntry
        error={tooShort ? t('account.tooShort', { count: MIN_PASSWORD_LENGTH }) : undefined}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      {registering && needsCode ? (
        <Input
          label={t('account.invite')}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect={false}
        />
      ) : null}
      {error ? (
        <Text color="danger" role="alert">
          {error}
        </Text>
      ) : null}
      <Button
        size="large"
        kind="primary"
        label={t(registering ? 'account.create' : 'account.signIn')}
        disabled={busy || !complete}
        onPress={() => void submit()}
      />
      {registering ? null : (
        <Text variant="small" color="inkMuted">
          {t('account.forgotten')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg } });
