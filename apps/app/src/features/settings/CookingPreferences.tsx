import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { CurrencyField } from '@/features/totals/CurrencyField';
import { useCurrency } from '@/features/totals/use-money';
import { SoundChoice } from '@/features/timers/SoundChoice';
import { space } from '@/theme/tokens';
import { Field, Stepper, Tabs } from '@/ui';
import { useChangeSettings, useSettings } from './use-settings';

const ovenModes = ['top_bottom', 'fan'] as const;
/** What the cooking timeline plans with. */
const kitchen = [
  { key: 'cooks', min: 1, max: 6 },
  { key: 'burners', min: 0, max: 12 },
  { key: 'ovens', min: 0, max: 4 },
] as const;

export function CookingPreferences() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  const currency = useCurrency();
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
      <CurrencyField value={currency} onChange={(code) => void change({ currency: code })} />
      <Field label={t('settings.oven')}>
        <Tabs
          label={t('settings.oven')}
          value={ovenModes.find((mode) => mode === settings?.ovenMode) ?? null}
          options={ovenModes.map((mode) => ({ value: mode, label: t(`oven.${mode}`) }))}
          onChange={(ovenMode) => void change({ ovenMode })}
        />
      </Field>
      <SoundChoice />
      {settings ? (
        <Field label={t('settings.kitchen')}>
          <View style={styles.kitchen}>
            {kitchen.map(({ key, min, max }) => (
              <Stepper
                key={key}
                value={settings[key]}
                min={min}
                max={max}
                text={t(`settings.${key}`, { count: settings[key] })}
                decreaseLabel={`${t(`settings.${key}`, { count: settings[key] })}: ${t('settings.fewer')}`}
                increaseLabel={`${t(`settings.${key}`, { count: settings[key] })}: ${t('settings.more')}`}
                onChange={(value) => void change({ [key]: value })}
              />
            ))}
          </View>
        </Field>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  kitchen: { alignItems: 'flex-start', gap: space.sm },
});
