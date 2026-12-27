import { api, type AiTask } from '@kirja/contracts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { space } from '@/theme/tokens';
import { Section, Switch, Text } from '@/ui';
import { isAiWanted, useServerOffer, wantsAi } from './features';

/** What AI does for one person, in the order they are likely to meet it. */
const uses: readonly AiTask[] = [
  'import_photo',
  'import_text',
  'create_variant',
  'suggest_improvements',
  'translate_recipe',
  'estimate_nutrition',
  'cooking_question',
  'substitution',
  'leftover_recipe',
  'pantry_photo',
  'receipt_photo',
  'enrich_ingredient',
  'find_duplicates',
  'search_words',
];

/** Turns AI on or off for one person, on all of their devices. */
export function AiSettings() {
  const { t } = useTranslation();
  const offer = useServerOffer();
  const settings = useSettings();
  const change = useChangeSettings();
  if (!offer) return null;
  if (!offer.ai) return <Text color="inkMuted">{t('ai.off')}</Text>;
  const isOn = settings ? isAiWanted(settings) : false;
  return (
    <View style={styles.content}>
      <Switch
        label={t('ai.use')}
        help={t('help.aiAnswer')}
        value={isOn}
        onChange={(on) => void change({ disabledAiFeatures: wantsAi(on) })}
      />
      <Text color="inkMuted">{t(isOn ? 'ai.useOn' : 'ai.useOff')}</Text>
      {isOn ? <Usage /> : null}
      <Section title={t('ai.whatFor')}>
        <View style={styles.uses}>
          {uses.map((task) => (
            <Text key={task}>{t(`aiUsage.tasks.${task}`)}</Text>
          ))}
        </View>
      </Section>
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
  uses: { gap: space.sm },
});
