import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { languageChoices, setLanguage, storedLanguage } from '@/i18n';
import { themeChoices, useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { IconButton, Screen, Tabs, Text } from '@/ui';

/** Languages are always listed by their own name, whatever the current language is. */
const languageNames = { de: 'Deutsch', en: 'English' };

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { choice, setChoice } = useTheme();
  const [language, setLanguageState] = useState(storedLanguage);
  return (
    <Screen
      title={t('settings.title')}
      before={
        <IconButton
          icon="back"
          label={t('common.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      }
    >
      <View style={styles.setting}>
        <Text variant="meta" color="inkMuted">
          {t('settings.language')}
        </Text>
        <Tabs
          label={t('settings.language')}
          value={language}
          options={languageChoices.map((value) => ({
            value,
            label: value === 'system' ? t('settings.system') : languageNames[value],
          }))}
          onChange={(value) => {
            setLanguageState(value);
            void setLanguage(value);
          }}
        />
      </View>
      <View style={styles.setting}>
        <Text variant="meta" color="inkMuted">
          {t('settings.theme')}
        </Text>
        <Tabs
          label={t('settings.theme')}
          value={choice}
          options={themeChoices.map((value) => ({ value, label: t(`settings.${value}`) }))}
          onChange={setChoice}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ setting: { gap: space.sm, maxWidth: 420 } });
