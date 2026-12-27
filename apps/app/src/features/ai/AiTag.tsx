import type { AiGroup } from '@kirja/contracts';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Tag } from '@/ui';
import { useServerFeatures } from './features';

/** Marks a setting or button behind which AI works. Not there while nothing uses AI. */
export function AiTag({ group }: { group: AiGroup }) {
  const { t } = useTranslation();
  if (!useServerFeatures()?.can[group]) return null;
  return (
    <View role="img" aria-label={t('ai.uses')}>
      <Tag kind="quiet" label={t('ai.title')} />
    </View>
  );
}
