import { api, MIN_PASSWORD_LENGTH } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { countPending } from '@/data/sync-engine';
import { useLive } from '@/data/use-live';
import { useApp, useUser } from '@/features/session/AppProvider';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Confirm, Input, Section, Text } from '@/ui';

type Dialog = 'signOut' | 'signOutAll' | 'delete' | null;

export default function AccountScreen() {
  const { t } = useTranslation();
  const user = useUser();
  // Accounts that someone else set up have neither an address nor a password.
  const hasPassword = user.email !== '';
  const runtime = useApp();
  const pending = useLive(['pending'], countPending);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [password, setPassword] = useState('');
  const { run, error, reset } = useAction();

  const open = (next: Dialog) => {
    setPassword('');
    reset();
    setDialog(next);
  };

  async function signOut() {
    await runtime.sync.run();
    // Without a connection the session ends on this device and expires on the server.
    await runtime.api.call(api.logout).catch(() => undefined);
    await runtime.leave();
  }

  return (
    <SettingsPage title={user.displayName}>
      {hasPassword ? <Text color="inkMuted">{user.email}</Text> : null}
      <Section title={t('account.devices')} help={t('account.devicesHelp')}>
        <View style={styles.buttons}>
          <Button label={t('account.signOut')} onPress={() => open('signOut')} />
          <Button label={t('account.signOutAll')} onPress={() => open('signOutAll')} />
        </View>
      </Section>
      {hasPassword ? <PasswordSection /> : <AddPassword />}
      <Section title={t('account.end')} help={t('account.deleteText')}>
        <View style={styles.buttons}>
          <Button label={t('account.delete')} onPress={() => open('delete')} />
        </View>
      </Section>

      <Confirm
        open={dialog === 'signOut'}
        onClose={() => setDialog(null)}
        title={t('account.signOut')}
        text={t(pending ? 'account.signOutPending' : 'account.signOutText', { count: pending })}
        action={t('account.signOut')}
        onConfirm={signOut}
      >
        {hasPassword ? null : <Text>{t('account.signOutNoPassword')}</Text>}
      </Confirm>
      <Confirm
        open={dialog === 'signOutAll'}
        onClose={() => setDialog(null)}
        title={t('account.signOutAll')}
        text={t('account.signOutAllText')}
        action={t('account.signOut')}
        onConfirm={async () => {
          await run(async () => {
            await runtime.sync.run();
            await runtime.api.call(api.logoutAll);
            await runtime.leave();
          });
        }}
      >
        {error ? (
          <Text color="danger" role="alert">
            {error}
          </Text>
        ) : null}
      </Confirm>
      <Confirm
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        title={t('account.delete')}
        text={t('account.deleteText')}
        action={t('common.delete')}
        disabled={hasPassword && password === ''}
        onConfirm={async () => {
          await run(async () => {
            await runtime.api.call(api.deleteAccount, { body: { password } });
            await runtime.leave();
          });
        }}
      >
        {hasPassword ? (
          <Input
            label={t('account.password')}
            value={password}
            onChangeText={setPassword}
            autoComplete="current-password"
            secureTextEntry
            error={error}
          />
        ) : error ? (
          <Text color="danger" role="alert">
            {error}
          </Text>
        ) : null}
      </Confirm>
    </SettingsPage>
  );
}

/** For an account that signs in with codes from someone else, until it has its own password. */
function AddPassword() {
  const { t } = useTranslation();
  const runtime = useApp();
  const { run, busy, error } = useAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const tooShort = password !== '' && password.length < MIN_PASSWORD_LENGTH;
  const isComplete = /^\S+@\S+\.\S+$/.test(email.trim()) && password !== '' && !tooShort;
  const save = () =>
    run(async () => {
      const body = { email: email.trim(), newPassword: password };
      await runtime.changeUser(await runtime.api.call(api.addPassword, { body }));
    });
  return (
    <Section title={t('account.addPassword')} help={t('account.addPasswordHelp')}>
      <View style={styles.form}>
        <Input
          label={t('account.email')}
          value={email}
          onChangeText={setEmail}
          autoComplete="email"
          autoCapitalize="none"
          inputMode="email"
        />
        <Input
          label={t('account.newPassword')}
          value={password}
          onChangeText={setPassword}
          autoComplete="new-password"
          secureTextEntry
          error={tooShort ? t('account.tooShort', { count: MIN_PASSWORD_LENGTH }) : error}
        />
        <View style={styles.buttons}>
          <Button
            label={t('common.save')}
            disabled={busy || !isComplete}
            onPress={() => void save()}
          />
        </View>
      </View>
    </Section>
  );
}

function PasswordSection() {
  const { t } = useTranslation();
  const runtime = useApp();
  const { run, busy, code, error } = useAction();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [changed, setChanged] = useState(false);
  const tooShort = next !== '' && next.length < MIN_PASSWORD_LENGTH;

  async function change() {
    const worked = await run(async () => {
      await runtime.api.call(api.changePassword, {
        body: { currentPassword: current, newPassword: next },
      });
    });
    if (!worked) return;
    setCurrent('');
    setNext('');
    setChanged(true);
  }

  return (
    <Section title={t('account.password')} help={t('account.passwordHelp')}>
      <View style={styles.form}>
        <Input
          label={t('account.currentPassword')}
          value={current}
          onChangeText={setCurrent}
          autoComplete="current-password"
          secureTextEntry
          error={code === 'invalid_credentials' ? t('account.wrongPassword') : undefined}
        />
        <Input
          label={t('account.newPassword')}
          value={next}
          onChangeText={(text) => {
            setNext(text);
            setChanged(false);
          }}
          autoComplete="new-password"
          secureTextEntry
          error={
            tooShort
              ? t('account.tooShort', { count: MIN_PASSWORD_LENGTH })
              : code !== 'invalid_credentials'
                ? error
                : undefined
          }
        />
        {changed ? (
          <Text color="positive" role="status">
            {t('account.passwordChanged')}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          <Button
            label={t('common.save')}
            disabled={busy || current === '' || next === '' || tooShort}
            onPress={() => void change()}
          />
        </View>
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  form: { gap: space.lg, maxWidth: 420 },
});
