import { api } from '@kirja/contracts';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp, useSession } from '@/features/session/AppProvider';
import { Welcome } from '@/features/session/Welcome';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Screen, Text } from '@/ui';

/** Target of invite links, for new people and for those who have an account already. */
export default function InviteScreen() {
  const { code, server } = useLocalSearchParams<{ code: string; server?: string }>();
  const { user, setupDone } = useSession();
  // Registering with the code has joined the household already.
  if (user && !setupDone) return <Redirect href="/setup" />;
  return user ? <Join code={code} /> : <Welcome inviteCode={code} server={server} />;
}

function Join({ code }: { code: string }) {
  const { t } = useTranslation();
  const { api: client, sync } = useApp();
  const { run, busy, error } = useAction();
  return (
    <Screen title={t('invites.join')}>
      <Text variant="heading">{code}</Text>
      {error ? (
        <Text color="accent" role="alert">
          {error}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        <Button size="large" label={t('common.cancel')} onPress={() => router.replace('/')} />
        <Button
          size="large"
          kind="primary"
          label={t('invites.accept')}
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await client.call(api.redeemInvite, { body: { code } });
              await sync.run();
              router.replace('/settings/household');
            })
          }
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ buttons: { flexDirection: 'row', gap: space.md } });
