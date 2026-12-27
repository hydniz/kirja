import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { CurrencyField } from '@/features/totals/CurrencyField';
import { useCurrency } from '@/features/totals/use-money';
import { SoundChoice } from '@/features/timers/SoundChoice';
import { space } from '@/theme/tokens';
import { Field, ListRow, Section, Stepper, Tabs } from '@/ui';
import { useChangeSettings, useSettings } from './use-settings';

const ovenModes = ['top_bottom', 'fan'] as const;
/** What the cooking timeline plans with. */
const kitchen = [
  { key: 'cooks', min: 1, max: 6 },
  { key: 'burners', min: 0, max: 12 },
  { key: 'ovens', min: 0, max: 4 },
] as const;

/** What recipes, prices and cook plans follow. */
export function CookingPreferences() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  const currency = useCurrency();
  return (
    <>
      <Section title={t('settings.amounts')}>
        <View style={styles.form}>
          <UnitsField />
          <CurrencyField
            value={currency}
            help={t('settings.currencyHelp')}
            onChange={(code) => void change({ currency: code })}
          />
        </View>
      </Section>
      <Section title={t('settings.kitchen')} help={t('settings.kitchenHelp')}>
        <View style={styles.form}>
          {settings ? (
            <View>
              {kitchen.map(({ key, min, max }) => {
                const label = t(`settings.${key}`);
                return (
                  <ListRow key={key} label={label}>
                    <Stepper
                      value={settings[key]}
                      min={min}
                      max={max}
                      text={String(settings[key])}
                      decreaseLabel={`${label}: ${t('settings.fewer')}`}
                      increaseLabel={`${label}: ${t('settings.more')}`}
                      onChange={(value) => void change({ [key]: value })}
                    />
                  </ListRow>
                );
              })}
            </View>
          ) : null}
          <OvenField />
          <SoundChoice />
        </View>
      </Section>
    </>
  );
}

/** Units recipes show amounts and temperatures in. */
export function UnitsField() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  return (
    <Field label={t('settings.units')} help={t('settings.unitsHelp')}>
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
  );
}

/** Heat temperatures are shown for. */
export function OvenField() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  return (
    <Field label={t('settings.oven')} help={t('settings.ovenHelp')}>
      <Tabs
        label={t('settings.oven')}
        value={ovenModes.find((mode) => mode === settings?.ovenMode) ?? null}
        options={ovenModes.map((mode) => ({ value: mode, label: t(`oven.${mode}`) }))}
        onChange={(ovenMode) => void change({ ovenMode })}
      />
    </Field>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, maxWidth: 420 },
});
