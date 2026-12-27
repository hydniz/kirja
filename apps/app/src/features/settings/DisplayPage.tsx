import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { followAppLanguage } from '@/features/recipes/languages';
import { languageChoices, setLanguage, storedLanguage } from '@/i18n';
import { themeChoices, useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Field, Tabs } from '@/ui';
import { DisplayOfDevice } from './DisplayOptions';
import { RecipeLanguages } from './RecipeLanguages';
import { SettingsPage } from './SettingsPage';
import { useChangeSettings, useSettings } from './use-settings';

/** Languages are always listed by their own name, whatever the current language is. */
const languageNames = { de: 'Deutsch', en: 'English' };

/** How Kirja looks and which languages it speaks. */
export function DisplayPage() {
  const { t, i18n } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  const { choice, setChoice } = useTheme();
  const [language, setLanguageState] = useState(storedLanguage);
  return (
    <SettingsPage title={t('settings.display')}>
      <DisplayOfDevice />
      <View style={styles.form}>
        <Field label={t('settings.language')} help={t('settings.languageHelp')}>
          <Tabs
            label={t('settings.language')}
            value={language}
            options={languageChoices.map((value) => ({
              value,
              label: value === 'system' ? t('settings.system') : languageNames[value],
            }))}
            onChange={(value) => {
              setLanguageState(value);
              const before = i18n.language;
              void setLanguage(value).then(() => {
                if (!settings) return;
                const recipeLanguages = followAppLanguage(
                  settings.recipeLanguages,
                  before,
                  i18n.language,
                );
                return change({ recipeLanguages });
              });
            }}
          />
        </Field>
        <Field label={t('settings.theme')} help={t('settings.themeHelp')}>
          <Tabs
            label={t('settings.theme')}
            value={choice}
            options={themeChoices.map((value) => ({ value, label: t(`settings.${value}`) }))}
            onChange={setChoice}
          />
        </Field>
      </View>
      <RecipeLanguages />
    </SettingsPage>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg, maxWidth: 420 } });
