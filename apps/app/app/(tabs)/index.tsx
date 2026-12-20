import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { IconButton, Screen, Text, useWideLayout } from '@/ui';

export default function RecipesScreen() {
  const { t } = useTranslation();
  const wide = useWideLayout();
  return (
    <Screen
      title={t('recipes.title')}
      actions={
        wide ? null : (
          <IconButton
            icon="person"
            label={t('nav.settings')}
            onPress={() => router.push('/settings')}
          />
        )
      }
    >
      <Text color="inkMuted">{t('recipes.empty')}</Text>
    </Screen>
  );
}
