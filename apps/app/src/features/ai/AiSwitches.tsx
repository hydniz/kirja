import { ALL_AI_FEATURES, aiGroups, isAiGroupOn } from '@kirja/contracts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { space } from '@/theme/tokens';
import { Collapsed, Switch, Text } from '@/ui';
import { withAi, withAiGroup } from './ai-choice';

/** One switch for everything, and one for each group of features. Counts on all devices. */
export function AiSwitches({ isCollapsed }: { isCollapsed?: boolean }) {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  if (!settings) return null;
  const disabled = settings.disabledAiFeatures;
  const save = (disabledAiFeatures: string[]) => void change({ disabledAiFeatures });
  const isOn = !disabled.includes(ALL_AI_FEATURES);
  const active = aiGroups.filter((group) => isAiGroupOn(disabled, group));
  const groups = (
    <View style={styles.groups}>
      {aiGroups.map((group) => (
        <Switch
          key={group}
          label={t(`ai.groups.${group}.title`)}
          detail={t(`ai.groups.${group}.detail`)}
          value={active.includes(group)}
          onChange={(on) => save(withAiGroup(disabled, group, on))}
        />
      ))}
    </View>
  );
  return (
    <View style={styles.content}>
      <Switch
        label={t('ai.use')}
        help={t('help.aiAnswer')}
        value={isOn}
        onChange={(on) => save(withAi(disabled, on))}
      />
      <Text color="inkMuted">
        {isOn
          ? [t('ai.useOn'), active.includes('ingredients') ? t('ai.useAuto') : ''].join(' ').trim()
          : t('ai.useOff')}
      </Text>
      {!isOn ? null : isCollapsed ? (
        <Collapsed
          title={t('ai.whatFor')}
          count={t('ai.groupsOn', { count: active.length, total: aiGroups.length })}
        >
          {groups}
        </Collapsed>
      ) : (
        groups
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg },
  groups: { gap: space.md },
});
