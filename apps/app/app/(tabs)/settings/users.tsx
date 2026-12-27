import { api, type User } from '@kirja/contracts';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { InviteSheet } from '@/features/household/InviteSheet';
import { PasswordLink } from '@/features/household/PasswordLink';
import { useApp, useUser } from '@/features/session/AppProvider';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { failureText, toFailure, type Failure } from '@/lib/failure-text';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, ListRow, LoadFailed, Sheet, Text } from '@/ui';

type Account = User & { createdAt: number; disabledAt: number | null };

/** Accounts on this server. Only admins get here, and only with a connection. */
export default function UsersScreen() {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const me = useUser();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState<Account | null>(null);
  const [inviting, setInviting] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const { run, busy, error } = useAction();

  const load = useCallback(
    () =>
      client.call(api.adminUsers).then(
        (result) => {
          setAccounts(result.users);
          setFailure(null);
        },
        (reason: unknown) => setFailure(toFailure(reason)),
      ),
    [client],
  );
  useEffect(() => void load(), [load]);

  const change = (body: { disabled?: boolean; isAdmin?: boolean }) =>
    run(async () => {
      await client.call(api.adminUpdateUser, { params: { id: selected!.id }, body });
      await load();
      setSelected(null);
    });
  const state = (account: Account) => {
    if (account.disabledAt !== null) return t('users.blocked');
    return account.isAdmin ? t('users.admin') : undefined;
  };

  return (
    <SettingsPage
      title={t('users.title')}
      help={t('users.help')}
      actions={<Button icon="plus" label={t('invites.create')} onPress={() => setInviting(true)} />}
    >
      {failure ? <LoadFailed text={failureText(t, failure)} onRetry={() => void load()} /> : null}
      <View>
        {accounts.map((account) => (
          <ListRow
            key={account.id}
            label={account.displayName}
            value={state(account)}
            onPress={account.id === me.id ? undefined : () => setSelected(account)}
          />
        ))}
      </View>
      <InviteSheet open={inviting} onClose={() => setInviting(false)} householdId={null} />
      <Sheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.displayName ?? ''}
      >
        <View style={styles.sheet}>
          <Text color="inkMuted">{selected?.email || t('helped.noEmail')}</Text>
          {error ? (
            <Text color="accent" role="alert">
              {error}
            </Text>
          ) : null}
          {selected?.email && selected.disabledAt === null ? (
            <PasswordLink userId={selected.id} />
          ) : null}
          <Button
            size="large"
            label={t(selected?.isAdmin ? 'users.removeAdmin' : 'users.makeAdmin')}
            disabled={busy}
            onPress={() => void change({ isAdmin: !selected?.isAdmin })}
          />
          <Button
            size="large"
            label={t(selected?.disabledAt ? 'users.unblock' : 'users.block')}
            disabled={busy}
            onPress={() => void change({ disabled: !selected?.disabledAt })}
          />
        </View>
      </Sheet>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({ sheet: { gap: space.md, paddingTop: space.xs } });
