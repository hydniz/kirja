import { api } from '@kirja/contracts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Text } from '@/ui';
import { AiSwitches } from './AiSwitches';
import { useServerFeatures, useServerOffer } from './features';

/** Turns AI on or off for one person, as a whole or in parts. */
export function AiSettings() {
  const { t } = useTranslation();
  const offer = useServerOffer();
  const features = useServerFeatures();
  if (!offer) return null;
  if (!offer.ai) return <Text color="inkMuted">{t('ai.off')}</Text>;
  return (
    <View style={styles.content}>
      <AiSwitches />
      {features?.ai ? <Usage /> : null}
    </View>
  );
}

/** How much of the daily limit is used. */
function Usage() {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  useEffect(() => {
    client.call(api.aiUsage).then(setUsage, () => undefined);
  }, [client]);
  if (!usage) return null;
  return <Text color="inkMuted">{t('ai.usage', { used: usage.used, limit: usage.limit })}</Text>;
}

const styles = StyleSheet.create({
  content: { gap: space.lg, maxWidth: 480 },
});
