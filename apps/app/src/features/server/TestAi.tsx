import { api } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { aiErrorKey } from '@/features/ai/error-codes';
import { useApp } from '@/features/session/AppProvider';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';

/** A model can take its time to wake up. */
const TIMEOUT = 120_000;

/** Asks the model one short question, so that a wrong key shows before someone needs it. */
export function TestAi() {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const { run, busy, error } = useAction();
  const [result, setResult] = useState<{ error: string | null; durationMs: number } | null>(null);
  return (
    <View style={styles.row}>
      <Button
        label={t(busy ? 'serverAdmin.testing' : 'serverAdmin.testAi')}
        disabled={busy}
        onPress={() => {
          setResult(null);
          void run(async () =>
            setResult(await client.call(api.adminTestAi, { timeoutMs: TIMEOUT })),
          );
        }}
      />
      {error || result?.error ? (
        <Text color="accent" role="alert" style={styles.text}>
          {error ?? t(aiErrorKey(result?.error ?? null))}
        </Text>
      ) : result ? (
        <Text color="positive" role="status" style={styles.text}>
          {t('serverAdmin.aiWorks', { count: Math.max(1, Math.round(result.durationMs / 1000)) })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  text: { flexShrink: 1 },
});
