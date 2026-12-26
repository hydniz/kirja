import { api } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSharedAddress } from '@/features/server/ConnectPhone';
import { useApp } from '@/features/session/AppProvider';
import { isWeb } from '@/lib/platform';
import { shareText } from '@/lib/share';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';

/** Lets an admin create a link with which someone chooses a new password. */
export function PasswordLink({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const shared = useSharedAddress();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { run, busy, error } = useAction();

  const create = () =>
    run(async () => {
      const { code } = await client.call(api.adminPasswordLink, { params: { id: userId } });
      const origin = shared ?? (isWeb ? window.location.origin : client.baseUrl);
      setLink(`${origin}/password/${code}`);
    });

  if (!link) {
    return (
      <View style={styles.content}>
        {error ? (
          <Text color="accent" role="alert">
            {error}
          </Text>
        ) : null}
        <Button
          size="large"
          label={t('passwordLink.create')}
          disabled={busy}
          onPress={() => void create()}
        />
      </View>
    );
  }
  return (
    <View style={styles.content}>
      <Text selectable>{link}</Text>
      <Text color="inkMuted">{t('passwordLink.hint')}</Text>
      <Button
        size="large"
        kind="primary"
        label={t(copied ? 'invites.copied' : isWeb ? 'invites.copy' : 'invites.share')}
        onPress={() => void shareText(link).then(setCopied)}
      />
    </View>
  );
}

const styles = StyleSheet.create({ content: { gap: space.md } });
