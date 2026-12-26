import { api } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Section, Text } from '@/ui';
import { Command } from './Command';

const SETUP = './setup.sh messages';

/** Where admins hear about problems without looking. The address stays on the server. */
export function Messages({ host }: { host: string | null }) {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const { run, busy, error } = useAction();
  const [sent, setSent] = useState<boolean | null>(null);
  return (
    <Section title={t('messages.title')}>
      <Text>{t('messages.about')}</Text>
      {host ? (
        <>
          <Text color="inkMuted">{t('messages.on', { host })}</Text>
          <View style={styles.row}>
            <Button
              label={t('messages.test')}
              busy={busy}
              onPress={() => {
                setSent(null);
                void run(async () => setSent((await client.call(api.adminTestMessage)).sent));
              }}
            />
            {error || sent === false ? (
              <Text color="accent" role="alert" style={styles.text}>
                {error ?? t('messages.failed')}
              </Text>
            ) : sent ? (
              <Text color="positive" role="status" style={styles.text}>
                {t('messages.sent')}
              </Text>
            ) : null}
          </View>
        </>
      ) : (
        <>
          <Text>{t('messages.off')}</Text>
          <Command text={SETUP} />
        </>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  text: { flexShrink: 1 },
});
