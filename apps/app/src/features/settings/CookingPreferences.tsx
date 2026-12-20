import { useTranslation } from 'react-i18next';
import { Field, Tabs } from '@/ui';
import { useChangeSettings, useSettings } from './use-settings';

const ovenModes = ['top_bottom', 'fan'] as const;

export function CookingPreferences() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  return (
    <>
      <Field label={t('settings.units')}>
        <Tabs
          label={t('settings.units')}
          value={settings?.units ?? null}
          options={[
            { value: 'metric', label: t('settings.metric') },
            { value: 'imperial', label: t('settings.imperial') },
          ]}
          onChange={(units) => void change({ units })}
        />
      </Field>
      <Field label={t('settings.oven')}>
        <Tabs
          label={t('settings.oven')}
          value={ovenModes.find((mode) => mode === settings?.ovenMode) ?? null}
          options={ovenModes.map((mode) => ({ value: mode, label: t(`oven.${mode}`) }))}
          onChange={(ovenMode) => void change({ ovenMode })}
        />
      </Field>
    </>
  );
}
